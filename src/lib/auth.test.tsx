import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/lib/auth';
import { notifyAuthExpired } from '@/lib/auth-token';
import { useProfileContext } from '@/lib/profile';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';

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
            email: 'userB@phillog.com',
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
        email: 'userA@phillog.com',
        name: '계정A',
        authProvider: 'LOCAL',
        pushEnabled: true,
        timezone: 'Asia/Seoul',
        createdAt: '2026-11-13T09:00:00+09:00',
      })
      .mockResolvedValueOnce({
        userId: 2,
        email: 'userB@phillog.com',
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
      email: 'userB@phillog.com',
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

    act(() => {
      notifyAuthExpired();
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-user')).toHaveTextContent('guest');
      expect(screen.getByTestId('selected-profile-id')).toHaveTextContent('none');
    });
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
