import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';
import { ProfilesPage } from './ProfilesPage';

function renderProfilesPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <ProfilesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfilesPage 다중 프로필 CRUD', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      });
    }

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@phillog.com',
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
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 2,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValue({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      allergyMemo: '페니실린 주의',
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      myRole: 'OWNER',
    });
  });

  it('SELF 프로필에는 삭제 버튼이 표시되지 않고 일반 프로필은 삭제할 수 있다', async () => {
    const deleteSpy = vi.spyOn(profileService, 'deleteProfile').mockResolvedValueOnce(null);

    renderProfilesPage();

    await screen.findByText('어머니');
    expect(screen.getByText('기본 본인(SELF) 프로필은 삭제할 수 없습니다.')).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole('button', { name: '삭제' });
    expect(deleteButtons).toHaveLength(1);

    fireEvent.click(deleteButtons[0]);
    const dialog = screen.getByRole('dialog', { name: '프로필 삭제 확인' });
    expect(dialog).toHaveAttribute('open');

    const confirmDeleteButtons = screen.getAllByRole('button', { name: '삭제' });
    fireEvent.click(confirmDeleteButtons[confirmDeleteButtons.length - 1]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(12);
    });
  });

  it('생활 시간대 슬롯과 missedThresholdMinutes를 입력해 새 프로필을 생성한다', async () => {
    const createSpy = vi.spyOn(profileService, 'createProfile').mockResolvedValueOnce({
      profileId: 15,
      ownerUserId: 1,
      name: '첫째 아이',
      relationship: 'CHILD',
      birthDate: '2020-04-01',
      age: 6,
      ageGroupWarningTarget: 'CHILD',
      gender: null,
      allergyMemo: null,
      morningSlotTime: '08:30:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '21:00:00',
      missedThresholdMinutes: 60,
      myRole: 'OWNER',
    });

    renderProfilesPage();
    await screen.findByText('홍길동');

    fireEvent.click(screen.getByRole('button', { name: '프로필 추가' }));
    fireEvent.change(screen.getByLabelText('이름 (별칭)'), { target: { value: '첫째 아이' } });
    fireEvent.change(screen.getByLabelText('관계'), { target: { value: 'CHILD' } });
    fireEvent.change(screen.getByLabelText('아침'), { target: { value: '08:30' } });
    fireEvent.change(screen.getByLabelText('취침 전'), { target: { value: '21:00' } });
    fireEvent.change(screen.getByLabelText('미복용 판정 유예 시간 (분)'), {
      target: { value: '60' },
    });

    fireEvent.click(screen.getByRole('button', { name: '프로필 생성' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '첫째 아이',
          relationship: 'CHILD',
          morningSlotTime: '08:30',
          bedtimeSlotTime: '21:00',
          missedThresholdMinutes: 60,
        }),
      );
    });
  });
});
