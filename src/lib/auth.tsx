import { QueryClientContext } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isExplicitAuthError, isTransientNetworkOrServerError } from '@/lib/api-client';
import { clearAppBadge } from '@/lib/app-badge';
import {
  clearAccessToken,
  getAccessToken,
  setOnAuthExpired,
  setOnAuthRefreshTransientFailure,
} from '@/lib/auth-token';
import { clearOfflineIntakeQueue } from '@/lib/offline-intake-queue';
import { clearAllOfflineSnapshots } from '@/lib/offline-snapshots';
import * as pushNotifications from '@/lib/push-notifications';
import {
  LEGACY_STORAGE_KEYS,
  STORAGE_KEYS,
  migrateLegacyStorageKey,
  removeLegacyStorageKey,
} from '@/lib/storage-migration';
import * as authService from '@/services/auth.service';
import type {
  AuthTokenResponse,
  LoginRequest,
  OAuth2LoginRequest,
  SignupRequest,
} from '@/services/auth.service';
import * as userService from '@/services/user.service';
import type { UserMe } from '@/services/user.service';

export const ACTIVE_PROFILE_STORAGE_KEY = STORAGE_KEYS.ACTIVE_PROFILE_ID;
export const LAST_USER_STORAGE_KEY = STORAGE_KEYS.LAST_USER;

function readStoredProfileId(): number | null {
  try {
    migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID, ACTIVE_PROFILE_STORAGE_KEY);
    const raw = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredProfileId(profileId: number | null) {
  try {
    if (profileId === null) {
      localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, String(profileId));
    }
    removeLegacyStorageKey(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID);
  } catch {
    // 저장소 접근 제한 환경 무시
  }
}

function isValidStoredUser(value: unknown): value is UserMe {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<UserMe>;
  return (
    typeof candidate.userId === 'number' &&
    Number.isInteger(candidate.userId) &&
    candidate.userId > 0 &&
    typeof candidate.email === 'string' &&
    typeof candidate.name === 'string'
  );
}

function readStoredLastUser(): UserMe | null {
  try {
    migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.LAST_USER, LAST_USER_STORAGE_KEY);
    const raw = localStorage.getItem(LAST_USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (isValidStoredUser(parsed)) {
      return parsed;
    }
    localStorage.removeItem(LAST_USER_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

function writeStoredLastUser(nextUser: UserMe | null) {
  try {
    if (nextUser === null) {
      localStorage.removeItem(LAST_USER_STORAGE_KEY);
    } else {
      localStorage.setItem(LAST_USER_STORAGE_KEY, JSON.stringify(nextUser));
    }
    removeLegacyStorageKey(LEGACY_STORAGE_KEYS.LAST_USER);
  } catch {
    // 저장소 접근 제한 환경 무시
  }
}

interface AuthContextValue {
  user: UserMe | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  activeProfileId: number | null;
  setActiveProfileId: (profileId: number | null) => void;
  login: (payload: LoginRequest) => Promise<AuthTokenResponse>;
  signup: (payload: SignupRequest) => Promise<AuthTokenResponse>;
  oauth2Login: (
    provider: 'kakao' | 'google',
    payload: OAuth2LoginRequest,
  ) => Promise<AuthTokenResponse>;
  logout: () => Promise<void>;
  clearSession: () => void;
  refreshUser: () => Promise<UserMe | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useContext(QueryClientContext);
  const [user, setUser] = useState<UserMe | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [activeProfileId, setActiveProfileIdState] = useState<number | null>(readStoredProfileId);
  const prevUserIdRef = useRef<number | null>(null);
  const userRef = useRef<UserMe | null>(user);
  const isInitializingRef = useRef(isInitializing);
  const needsSessionRecoveryRef = useRef(false);
  const recoveryPromiseRef = useRef<Promise<void> | null>(null);
  const authEpochRef = useRef(0);

  useEffect(() => {
    userRef.current = user;
    isInitializingRef.current = isInitializing;
  }, [user, isInitializing]);

  const setActiveProfileId = useCallback((profileId: number | null) => {
    setActiveProfileIdState(profileId);
    writeStoredProfileId(profileId);
  }, []);

  const persistUserSession = useCallback((nextUser: UserMe) => {
    setUser(nextUser);
    writeStoredLastUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    authEpochRef.current += 1;
    needsSessionRecoveryRef.current = false;
    clearAccessToken();
    writeStoredLastUser(null);
    clearAllOfflineSnapshots();
    clearOfflineIntakeQueue();
    void clearAppBadge();
    setUser(null);
    setActiveProfileId(null);
  }, [setActiveProfileId]);

  const userId = user?.userId ?? null;
  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = userId;
    if (prevUserId === null || prevUserId === userId) {
      return;
    }
    if (userId === null) {
      // 인증 상태가 false로 커밋된 뒤 캐시를 비워 비인증 중 불필요한 재요청을 방지
      queryClient?.clear();
      return;
    }
    // 로그아웃을 거치지 않은 직접 계정 전환 시에도 이전 사용자 캐시 및 오프라인 큐 제거
    clearOfflineIntakeQueue(prevUserId);
    queryClient?.removeQueries({
      predicate: (query) => {
        const key = query.queryKey;
        const isCurrentUserProfile =
          (key[0] === 'profiles' || key[0] === 'profile') && key[1] === userId;
        return !isCurrentUserProfile;
      },
    });
  }, [queryClient, userId]);

  const refreshUser = useCallback(async (): Promise<UserMe | null> => {
    if (!getAccessToken()) {
      return null;
    }
    const me = await userService.getMyInfo();
    persistUserSession(me);
    return me;
  }, [persistUserSession]);

  const completeAuth = useCallback(
    async (authResult: AuthTokenResponse): Promise<AuthTokenResponse> => {
      authEpochRef.current += 1;
      needsSessionRecoveryRef.current = false;
      setActiveProfileId(authResult.defaultProfileId);
      try {
        const me = await userService.getMyInfo();
        persistUserSession(me);
        if (me.pushEnabled) {
          void pushNotifications.syncExistingPushSubscription({ pushEnabled: me.pushEnabled });
        }
      } catch {
        // 사용자 상세 조회가 일시 실패해도 토큰 기반 기본 정보로 세션 유지
        persistUserSession({
          userId: authResult.userId,
          email: authResult.email,
          name: authResult.name,
          authProvider: authResult.authProvider ?? 'LOCAL',
          pushEnabled: true,
          timezone: 'Asia/Seoul',
          createdAt: new Date().toISOString(),
        });
      }
      return authResult;
    },
    [persistUserSession, setActiveProfileId],
  );

  const retrySessionRecovery = useCallback(
    async (source: 'online' | 'focus') => {
      if (isInitializingRef.current || !userRef.current) {
        return;
      }
      if (!needsSessionRecoveryRef.current && getAccessToken()) {
        return;
      }
      if (
        source === 'focus' &&
        typeof navigator !== 'undefined' &&
        navigator.onLine === false
      ) {
        return;
      }
      if (recoveryPromiseRef.current) {
        return recoveryPromiseRef.current;
      }

      const epoch = authEpochRef.current;
      const task = (async () => {
        try {
          await authService.refreshSession();
          if (authEpochRef.current !== epoch) {
            return;
          }
          const me = await userService.getMyInfo();
          if (authEpochRef.current !== epoch) {
            return;
          }
          needsSessionRecoveryRef.current = false;
          persistUserSession(me);
          if (me.pushEnabled) {
            void pushNotifications.syncExistingPushSubscription({ pushEnabled: me.pushEnabled });
          }
          await queryClient?.invalidateQueries({ queryKey: ['profiles', me.userId] });
        } catch (error) {
          if (authEpochRef.current !== epoch) {
            return;
          }
          if (isExplicitAuthError(error)) {
            clearSession();
          }
        } finally {
          recoveryPromiseRef.current = null;
        }
      })();

      recoveryPromiseRef.current = task;
      return task;
    },
    [clearSession, persistUserSession, queryClient],
  );

  useEffect(() => {
    setOnAuthExpired(() => {
      clearSession();
    });
    setOnAuthRefreshTransientFailure(() => {
      needsSessionRecoveryRef.current = true;
    });
    return () => {
      setOnAuthExpired(null);
      setOnAuthRefreshTransientFailure(null);
    };
  }, [clearSession]);

  useEffect(() => {
    const handleOnline = () => {
      void retrySessionRecovery('online');
    };
    const handleFocus = () => {
      void retrySessionRecovery('focus');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
    };
  }, [retrySessionRecovery]);

  useEffect(() => {
    let cancelled = false;
    const epoch = authEpochRef.current;

    async function bootstrapSession() {
      try {
        await authService.refreshSession();
        const me = await userService.getMyInfo();
        if (!cancelled && authEpochRef.current === epoch) {
          needsSessionRecoveryRef.current = false;
          persistUserSession(me);
          if (me.pushEnabled) {
            void pushNotifications.syncExistingPushSubscription({ pushEnabled: me.pushEnabled });
          }
        }
      } catch (error) {
        if (cancelled || authEpochRef.current !== epoch) {
          return;
        }
        const cachedUser = readStoredLastUser();
        if (isTransientNetworkOrServerError(error) && cachedUser) {
          needsSessionRecoveryRef.current = true;
          setUser(cachedUser);
          return;
        }
        if (isExplicitAuthError(error) || !cachedUser) {
          clearSession();
          return;
        }
        clearAccessToken();
        setUser(null);
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [clearSession, persistUserSession]);

  const login = useCallback(
    async (payload: LoginRequest) => {
      const result = await authService.login(payload);
      return completeAuth(result);
    },
    [completeAuth],
  );

  const signup = useCallback(
    async (payload: SignupRequest) => {
      const result = await authService.signup(payload);
      return completeAuth(result);
    },
    [completeAuth],
  );

  const oauth2Login = useCallback(
    async (provider: 'kakao' | 'google', payload: OAuth2LoginRequest) => {
      const result = await authService.oauth2Login(provider, payload);
      return completeAuth(result);
    },
    [completeAuth],
  );

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    needsSessionRecoveryRef.current = false;
    try {
      await pushNotifications.unsubscribeWebPush().catch(() => false);
      await authService.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isInitializing,
        activeProfileId,
        setActiveProfileId,
        login,
        signup,
        oauth2Login,
        logout,
        clearSession,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** AuthProvider 미포함 격리 테스트 등에서도 안전하게 사용할 수 있는 선택적 인증 컨텍스트 훅 */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

/** 인증 상태 및 인증 액션 접근 훅 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth는 AuthProvider 내부에서 사용해야 합니다.');
  }
  return ctx;
}
