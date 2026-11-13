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
import {
  clearAccessToken,
  getAccessToken,
  setOnAuthExpired,
} from '@/lib/auth-token';
import * as pushNotifications from '@/lib/push-notifications';
import * as authService from '@/services/auth.service';
import type {
  AuthTokenResponse,
  LoginRequest,
  OAuth2LoginRequest,
  SignupRequest,
} from '@/services/auth.service';
import * as userService from '@/services/user.service';
import type { UserMe } from '@/services/user.service';

const ACTIVE_PROFILE_STORAGE_KEY = 'phill-log-active-profile-id';

function readStoredProfileId(): number | null {
  try {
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
  refreshUser: () => Promise<UserMe | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useContext(QueryClientContext);
  const [user, setUser] = useState<UserMe | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [activeProfileId, setActiveProfileIdState] = useState<number | null>(readStoredProfileId);
  const prevUserIdRef = useRef<number | null>(null);

  const setActiveProfileId = useCallback((profileId: number | null) => {
    setActiveProfileIdState(profileId);
    writeStoredProfileId(profileId);
  }, []);

  const clearSession = useCallback(() => {
    clearAccessToken();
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
    // 로그아웃을 거치지 않은 직접 계정 전환 시에도 이전 사용자 캐시만 제거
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
    setUser(me);
    return me;
  }, []);

  const completeAuth = useCallback(
    async (authResult: AuthTokenResponse): Promise<AuthTokenResponse> => {
      setActiveProfileId(authResult.defaultProfileId);
      try {
        const me = await userService.getMyInfo();
        setUser(me);
      } catch {
        // 사용자 상세 조회가 일시 실패해도 토큰 기반 기본 정보로 세션 유지
        setUser({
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
    [setActiveProfileId],
  );

  useEffect(() => {
    setOnAuthExpired(() => {
      clearSession();
    });
    return () => setOnAuthExpired(null);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      try {
        await authService.refreshSession();
        const me = await userService.getMyInfo();
        if (!cancelled) {
          setUser(me);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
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
  }, [clearSession]);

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
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** 인증 상태 및 인증 액션 접근 훅 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth는 AuthProvider 내부에서 사용해야 합니다.');
  }
  return ctx;
}
