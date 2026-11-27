import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import { useProfileContext } from '@/lib/profile';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';
import { ProfileSwitcher } from './ProfileSwitcher';

function SwitcherProbe() {
  const { selectedProfileId } = useProfileContext();
  const depQuery = useQuery({
    queryKey: ['medications', selectedProfileId],
    queryFn: () => Promise.resolve(`meds-for-${selectedProfileId}`),
    enabled: selectedProfileId !== null,
  });

  return (
    <div>
      <ProfileSwitcher />
      <div data-testid="active-profile">{selectedProfileId}</div>
      <div data-testid="dependent-query">{depQuery.data}</div>
    </div>
  );
}

describe('ProfileSwitcher 상단 프로필 전환 및 캐시 동기화', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '10');
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-05-15',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        profileImageUrl: null,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        profileImageUrl: 'https://media.ttagyulab.com/profiles/12/mother.jpg',
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 3,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockImplementation(async (id) => ({
      profileId: id,
      ownerUserId: 1,
      name: id === 12 ? '어머니' : '홍길동',
      relationship: id === 12 ? 'PARENT' : 'SELF',
      birthDate: null,
      age: null,
      ageGroupWarningTarget: id === 12 ? 'SENIOR' : 'ADULT',
      gender: null,
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    }));
  });

  it('프로필 전환 시 activeProfileId와 하위 TanStack Query 캐시가 즉시 동기화된다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter>
            <SwitcherProbe />
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const select = await screen.findByLabelText('복약 대상 프로필 선택');
    await waitFor(() => {
      expect(screen.getByTestId('dependent-query')).toHaveTextContent('meds-for-10');
    });
    // profileImageUrl이 없는 홍길동 프로필은 이니셜 폴백('홍') 표시
    expect(screen.getByTestId('profile-avatar-fallback')).toHaveTextContent('홍');

    fireEvent.change(select, { target: { value: '12' } });

    await waitFor(() => {
      expect(screen.getByTestId('active-profile')).toHaveTextContent('12');
      expect(screen.getByTestId('dependent-query')).toHaveTextContent('meds-for-12');
    });
    // profileImageUrl이 있는 어머니 프로필로 전환 시 lazy-loading 이미지 렌더링
    const avatarImg = document.querySelector('img[src="https://media.ttagyulab.com/profiles/12/mother.jpg"]');
    expect(avatarImg).not.toBeNull();
    expect(avatarImg).toHaveAttribute('loading', 'lazy');
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('12');
  });
});
