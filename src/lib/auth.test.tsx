import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as appBadge from '@/lib/app-badge';
import {
  ACTIVE_PROFILE_STORAGE_KEY,
  AuthProvider,
  LAST_USER_STORAGE_KEY,
  useAuth,
} from '@/lib/auth';
import { notifyAuthExpired, setAccessToken } from '@/lib/auth-token';
import { OFFLINE_INTAKE_QUEUE_KEY, enqueueOfflineIntakeStatus } from '@/lib/offline-intake-queue';
import { SNAPSHOT_KEY_PREFIX, buildSnapshotStorageKey } from '@/lib/offline-snapshots';
import { useProfileContext } from '@/lib/profile';
import * as pushNotifications from '@/lib/push-notifications';
import { LEGACY_STORAGE_KEYS } from '@/lib/storage-migration';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode, TransientErrorCode } from '@/types/error-codes';

function SessionSwitchProbe() {
  const { user, isAuthenticated, login } = useAuth();
  const { selectedProfileId, selectedProfile, profiles } = useProfileContext();

  return (
    <div>
      <div data-testid="auth-user">{user ? `${user.userId}:${user.name}` : 'guest'}</div>
      <div data-testid="selected-profile-id">{selectedProfileId ?? 'none'}</div>
      <div data-testid="selected-profile-name">{selectedProfile?.name ?? 'none'}</div>
      <div data-testid="profiles-count">{profiles.length}</div>
      <button
        type="button"
        onClick={() =>
          void login({
            email: 'userB@yakieum.com',
            password: 'Password123!',
          })
        }
      >
        계정 B 로그인
      </button>
      <div data-testid="auth-state">{String(isAuthenticated)}</div>
    </div>
  );
}

describe('AuthProvider 세션 만료 캐시 초기화 및 사용자별 프로필 분리', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('notifyAuthExpired 호출 시 React Query 캐시를 비우고 동일 탭 재로그인에서 이전 계정 프로필을 참조하지 않는다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-a',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo')
      .mockResolvedValueOnce({
        userId: 1,
        email: 'userA@yakieum.com',
        name: '계정A',
        authProvider: 'LOCAL',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-13T09:00:00+09:00',
      })
      .mockResolvedValueOnce({
        userId: 2,
        email: 'userB@yakieum.com',
        name: '계정B',
        authProvider: 'LOCAL',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-13T09:05:00+09:00',
      });

    const getProfilesSpy = vi
      .spyOn(profileService, 'getProfiles')
      .mockResolvedValueOnce([
        {
          profileId: 10,
          name: '계정A_본인',
          relationship: 'SELF',
          birthDate: '1990-01-01',
          ageGroupWarningTarget: 'ADULT',
          pregnantOrNursing: false,
          myRole: 'OWNER',
          isShared: false,
          activeMedicationCount: 1,
        },
      ])
      .mockResolvedValueOnce([
        {
          profileId: 20,
          name: '계정B_본인',
          relationship: 'SELF',
          birthDate: '1988-02-02',
          ageGroupWarningTarget: 'ADULT',
          pregnantOrNursing: false,
          myRole: 'OWNER',
          isShared: false,
          activeMedicationCount: 0,
        },
      ]);

    const getProfileSpy = vi
      .spyOn(profileService, 'getProfile')
      .mockImplementation(async (profileId) => ({
        profileId,
        ownerUserId: profileId === 10 ? 1 : 2,
        name: profileId === 10 ? '계정A_본인' : '계정B_본인',
        relationship: 'SELF',
        birthDate: '1990-01-01',
        age: 36,
        ageGroupWarningTarget: 'ADULT',
        gender: 'MALE',
        pregnantOrNursing: false,
        allergyMemo: null,
        morningSlotTime: '08:00:00',
        lunchSlotTime: '12:30:00',
        dinnerSlotTime: '18:30:00',
        bedtimeSlotTime: '22:30:00',
        missedThresholdMinutes: 120,
        myRole: 'OWNER',
      }));

    vi.spyOn(authService, 'login').mockResolvedValueOnce({
      userId: 2,
      email: 'userB@yakieum.com',
      name: '계정B',
      authProvider: 'LOCAL',
      defaultProfileId: 20,
      accessToken: 'token-b',
      accessTokenExpiresIn: 3600,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SessionSwitchProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('selected-profile-id')).toHaveTextContent('10');
      expect(screen.getByTestId('selected-profile-name')).toHaveTextContent('계정A_본인');
    });
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);
    expect(
      localStorage.getItem(buildSnapshotStorageKey({ userId: 1, resource: 'profiles' })),
    ).not.toBeNull();

    act(() => {
      notifyAuthExpired();
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('guest');
      expect(screen.getByTestId('selected-profile-id')).toHaveTextContent('none');
    });
    expect(
      Object.keys(localStorage).some((key) => key.startsWith(SNAPSHOT_KEY_PREFIX)),
    ).toBe(false);
    // 세션 만료 직후 추가 getProfiles 호출 없이 캐시가 완전히 비워져야 함
    expect(getProfilesSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['profiles', 1])).toBeUndefined();
    expect(queryClient.getQueryData(['profile', 1, 10])).toBeUndefined();
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .every((query) => query.state.data === undefined),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: '계정 B 로그인' }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('2:계정B');
      expect(screen.getByTestId('selected-profile-id')).toHaveTextContent('20');
      expect(screen.getByTestId('selected-profile-name')).toHaveTextContent('계정B_본인');
    });

    expect(getProfilesSpy).toHaveBeenCalledTimes(2);
    // 계정 B 로그인 이후 이전 계정 A의 프로필(10)을 조회하지 않음을 검증
    const profileCallsAfterB = getProfileSpy.mock.calls.map(([id]) => id);
    expect(profileCallsAfterB).toContain(20);
    expect(profileCallsAfterB.filter((id) => id === 10)).toHaveLength(1);
  });
});

function OfflineSessionProbe() {
  const { user, isAuthenticated, isInitializing, activeProfileId, refreshUser, logout, signup, oauth2Login } =
    useAuth();

  return (
    <div>
      <div data-testid="init-state">{String(isInitializing)}</div>
      <div data-testid="auth-state">{String(isAuthenticated)}</div>
      <div data-testid="user-name">{user?.name ?? 'guest'}</div>
      <div data-testid="active-profile-id">{activeProfileId ?? 'none'}</div>
      <button type="button" onClick={() => void refreshUser()}>
        사용자 갱신
      </button>
      <button
        type="button"
        onClick={() =>
          void signup({
            email: 'new@yakieum.com',
            password: 'Password123!',
            name: '신규가입자',
          })
        }
      >
        회원가입
      </button>
      <button
        type="button"
        onClick={() =>
          void oauth2Login('kakao', {
            authorizationCode: 'kakao-code',
            redirectUri: 'http://localhost:5173/oauth2/callback/kakao',
          })
        }
      >
        카카오로그인
      </button>
      <button type="button" onClick={() => void logout()}>
        로그아웃
      </button>
    </div>
  );
}

describe('AuthProvider 일시 장애 세션 보존(Option 2-A) 및 스냅샷 복구', () => {
  const savedUser: userService.UserMe = {
    userId: 7,
    email: 'saved@yakieum.com',
    name: '저장사용자',
    authProvider: 'LOCAL',
    pushEnabled: true,
    timezone: 'Asia/Seoul',
    createdAt: '2026-11-15T09:00:00+09:00',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('bootstrapSession이 503·오프라인(ERR_NETWORK)으로 실패해도 마지막 스냅샷(yakieum-last-user)과 activeProfileId를 보존한다', async () => {
    expect(LAST_USER_STORAGE_KEY).toBe('yakieum-last-user');
    expect(ACTIVE_PROFILE_STORAGE_KEY).toBe('yakieum-active-profile-id');
    localStorage.setItem(LAST_USER_STORAGE_KEY, JSON.stringify(savedUser));
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '42');

    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(
      new ApiError({
        status: 503,
        code: TransientErrorCode.HTTP_503,
        message: 'Service Unavailable',
      }),
    );

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('init-state')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    expect(screen.getByTestId('user-name')).toHaveTextContent('저장사용자');
    expect(screen.getByTestId('active-profile-id')).toHaveTextContent('42');
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).not.toBeNull();
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('42');
  });

  it('구 phill-log-last-user·phill-log-active-profile-id 키가 있으면 yakieum-* 키로 1회 이관하고 세션을 보존한다', async () => {
    localStorage.setItem(LEGACY_STORAGE_KEYS.LAST_USER, JSON.stringify(savedUser));
    localStorage.setItem(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID, '42');

    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(
      new ApiError({
        status: 503,
        code: TransientErrorCode.HTTP_503,
        message: 'Service Unavailable',
      }),
    );

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('init-state')).toHaveTextContent('false');
    });

    expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    expect(screen.getByTestId('user-name')).toHaveTextContent('저장사용자');
    expect(screen.getByTestId('active-profile-id')).toHaveTextContent('42');
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).toContain('저장사용자');
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('42');
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.LAST_USER)).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.ACTIVE_PROFILE_ID)).toBeNull();
  });

  it('일시 장애 복구 후 online·창 focus 이벤트 시 백그라운드 refreshSession으로 최신 사용자 스냅샷을 갱신한다', async () => {
    localStorage.setItem(LAST_USER_STORAGE_KEY, JSON.stringify(savedUser));
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '42');

    const refreshSpy = vi
      .spyOn(authService, 'refreshSession')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_OFFLINE,
          message: 'Network Error',
          networkCode: 'ERR_NETWORK',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_TIMEOUT,
          message: 'timeout of 8000ms exceeded',
          networkCode: 'ECONNABORTED',
        }),
      )
      .mockResolvedValueOnce({
        accessToken: 'recovered-token',
        accessTokenExpiresIn: 3600,
      });

    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      ...savedUser,
      name: '복구된사용자',
    });

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
      expect(screen.getByTestId('user-name')).toHaveTextContent('저장사용자');
    });

    // 1차 online 이벤트에서 타임아웃 발생 시에도 세션 보존
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    expect(refreshSpy).toHaveBeenCalledTimes(2);

    // 창 focus 복귀 시 재시도 성공 -> 최신 사용자 정보 및 스냅샷 갱신
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('복구된사용자');
    });
    expect(refreshSpy).toHaveBeenCalledTimes(3);
    expect(JSON.parse(localStorage.getItem(LAST_USER_STORAGE_KEY)!).name).toBe('복구된사용자');
  });

  it('백그라운드 재시도 또는 초기 부트스트랩에서 명시적 401/403 반환 시 스냅샷과 세션을 정리한다', async () => {
    localStorage.setItem(LAST_USER_STORAGE_KEY, JSON.stringify(savedUser));
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '42');

    vi.spyOn(authService, 'refreshSession')
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          code: TransientErrorCode.HTTP_503,
          message: 'Service Unavailable',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({
          status: 401,
          code: ErrorCode.AUTH_REFRESH_TOKEN_EXPIRED,
          message: 'Expired',
        }),
      );

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    });

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('false');
      expect(screen.getByTestId('active-profile-id')).toHaveTextContent('none');
    });
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBeNull();
  });

  it('초기 bootstrapSession 자체가 명시적 403 거부이면 즉시 스냅샷을 정리하고 비인증으로 전환한다', async () => {
    localStorage.setItem(LAST_USER_STORAGE_KEY, JSON.stringify(savedUser));
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '42');

    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(
      new ApiError({
        status: 403,
        code: ErrorCode.AUTH_UNAUTHORIZED,
        message: 'Forbidden',
      }),
    );

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('init-state')).toHaveTextContent('false');
    });
    expect(screen.getByTestId('auth-state')).toHaveTextContent('false');
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBeNull();
  });

  it('회원가입·OAuth2·refreshUser 성공 시 스냅샷을 갱신하고 명시적 logout 시 정리한다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));
    vi.spyOn(authService, 'signup').mockImplementationOnce(async () => {
      setAccessToken('signup-token');
      return {
        userId: 11,
        email: 'new@yakieum.com',
        name: '신규가입자',
        authProvider: 'LOCAL',
        defaultProfileId: 101,
        accessToken: 'signup-token',
        accessTokenExpiresIn: 3600,
      };
    });
    vi.spyOn(authService, 'oauth2Login').mockImplementationOnce(async () => {
      setAccessToken('kakao-token');
      return {
        userId: 12,
        email: 'kakao@yakieum.com',
        name: '카카오사용자',
        authProvider: 'KAKAO',
        defaultProfileId: 102,
        accessToken: 'kakao-token',
        accessTokenExpiresIn: 3600,
      };
    });
    vi.spyOn(userService, 'getMyInfo')
      .mockResolvedValueOnce({
        userId: 11,
        email: 'new@yakieum.com',
        name: '신규가입자',
        authProvider: 'LOCAL',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-15T10:00:00+09:00',
      })
      .mockResolvedValueOnce({
        userId: 11,
        email: 'new@yakieum.com',
        name: '이름수정됨',
        authProvider: 'LOCAL',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-15T10:00:00+09:00',
      })
      .mockResolvedValueOnce({
        userId: 12,
        email: 'kakao@yakieum.com',
        name: '카카오사용자',
        authProvider: 'KAKAO',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-15T10:05:00+09:00',
      });
    vi.spyOn(authService, 'logout').mockResolvedValueOnce(undefined);

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('init-state')).toHaveTextContent('false');
    });

    fireEvent.click(screen.getByRole('button', { name: '회원가입' }));
    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('신규가입자');
    });
    expect(JSON.parse(localStorage.getItem(LAST_USER_STORAGE_KEY)!).userId).toBe(11);

    fireEvent.click(screen.getByRole('button', { name: '사용자 갱신' }));
    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('이름수정됨');
    });
    expect(JSON.parse(localStorage.getItem(LAST_USER_STORAGE_KEY)!).name).toBe('이름수정됨');

    fireEvent.click(screen.getByRole('button', { name: '카카오로그인' }));
    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('카카오사용자');
    });
    expect(JSON.parse(localStorage.getItem(LAST_USER_STORAGE_KEY)!).authProvider).toBe('KAKAO');
    localStorage.setItem(
      buildSnapshotStorageKey({ userId: 12, profileId: 102, resource: 'medications', variant: 'active' }),
      JSON.stringify({ savedAt: '2026-11-15T10:05:00+09:00', data: [] }),
    );
    enqueueOfflineIntakeStatus({ userId: 12, profileId: 102, logId: 901, status: 'TAKEN' });
    expect(localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));
    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('false');
    });
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY)).toBeNull();
    expect(
      Object.keys(localStorage).some((key) => key.startsWith(SNAPSHOT_KEY_PREFIX)),
    ).toBe(false);
  });

  it('세션 복구 및 로그인 시 pushEnabled가 true면 기존 Web Push 구독을 멱등 재동기화하고 false면 건너뛴다', async () => {
    const syncSpy = vi
      .spyOn(pushNotifications, 'syncExistingPushSubscription')
      .mockResolvedValue(null);

    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-sync-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      ...savedUser,
      pushEnabled: true,
    });

    const { unmount } = render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    });
    expect(syncSpy).toHaveBeenCalledWith({ pushEnabled: true });
    unmount();

    syncSpy.mockClear();
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-sync-2',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      ...savedUser,
      pushEnabled: false,
    });

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    });
    expect(syncSpy).not.toHaveBeenCalled();
  });

  it('세션 만료(notifyAuthExpired) 및 로그아웃(clearSession) 시 앱 아이콘 배지를 초기화한다', async () => {
    const clearBadgeSpy = vi.spyOn(appBadge, 'clearAppBadge').mockResolvedValue(true);

    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-badge-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce(savedUser);
    vi.spyOn(authService, 'logout').mockResolvedValueOnce(undefined);

    render(
      <AuthProvider>
        <OfflineSessionProbe />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true');
    });

    clearBadgeSpy.mockClear();

    // 1. 명시적 로그아웃 -> clearSession -> clearAppBadge 호출
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));
    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('false');
    });
    expect(clearBadgeSpy).toHaveBeenCalledTimes(1);

    // 2. 세션 만료 콜백 -> clearSession -> clearAppBadge 호출
    act(() => {
      notifyAuthExpired();
    });
    expect(clearBadgeSpy).toHaveBeenCalledTimes(2);
  });
});
