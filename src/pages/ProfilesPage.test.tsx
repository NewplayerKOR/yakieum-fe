import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import * as shareService from '@/services/share.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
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

  it('초대 코드 수락 시 만료 오류(SHARE_INVITE_INVALID)를 표시하고 유효 코드 입력 시 공유 프로필을 추가한다', async () => {
    const acceptSpy = vi
      .spyOn(shareService, 'acceptShareInvite')
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: ErrorCode.SHARE_INVITE_INVALID,
          message: '만료됨',
        }),
      )
      .mockResolvedValueOnce({
        shareId: 55,
        profileId: 20,
        profileName: '외할머니',
        ownerName: '김보호',
        shareRole: 'CAREGIVER_EDITOR',
        receiveMissedAlert: true,
        status: 'ACCEPTED',
      });

    renderProfilesPage();
    await screen.findByText('홍길동');

    fireEvent.click(screen.getByRole('button', { name: '초대 코드 수락' }));
    fireEvent.change(screen.getByLabelText('초대 코드'), { target: { value: 'pl-9f8a-2c4b' } });
    fireEvent.click(screen.getByRole('button', { name: '공유 수락' }));

    expect(
      await screen.findByText('유효하지 않거나 만료된 초대 코드입니다.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '공유 수락' }));

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenNthCalledWith(2, { inviteCode: 'PL-9F8A-2C4B' });
    });
    expect(
      await screen.findByText("'외할머니' (김보호님 공유) 프로필을 추가하고 선택했습니다."),
    ).toBeInTheDocument();
  });

  it('myRole에 따라 VIEWER는 상세·공유 현황만, CAREGIVER_EDITOR는 수정·공유 현황을, OWNER는 삭제·공유 관리를 표시한다', async () => {
    vi.spyOn(profileService, 'getProfiles').mockResolvedValueOnce([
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
        myRole: 'CAREGIVER_EDITOR',
        isShared: true,
        ownerName: '이보호',
        activeMedicationCount: 2,
      },
      {
        profileId: 13,
        name: '아버지',
        relationship: 'PARENT',
        birthDate: '1950-01-10',
        ageGroupWarningTarget: 'SENIOR',
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '이보호',
        activeMedicationCount: 1,
      },
    ]);

    renderProfilesPage();

    await screen.findByText('아버지');
    expect(screen.getAllByRole('button', { name: '공유 관리' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: '공유 현황' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '수정' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '상세' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('프로필 수정 시 allergyMemo를 비워 저장하면 빈 문자열("")을 전송해 기존 메모를 초기화한다', async () => {
    const updateSpy = vi.spyOn(profileService, 'updateProfile').mockResolvedValueOnce({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      allergyMemo: '',
      morningSlotTime: '07:30:00',
      lunchSlotTime: '12:00:00',
      dinnerSlotTime: '18:00:00',
      bedtimeSlotTime: '21:30:00',
      missedThresholdMinutes: 90,
      myRole: 'OWNER',
    });

    renderProfilesPage();
    await screen.findByText('어머니');

    const editButtons = screen.getAllByRole('button', { name: '수정' });
    fireEvent.click(editButtons[1]);

    const allergyInput = await screen.findByLabelText('알레르기 · 기저질환 메모');
    await waitFor(() => {
      expect(allergyInput).toHaveValue('페니실린 주의');
    });

    fireEvent.change(allergyInput, { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('생년월일'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('성별'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          allergyMemo: '',
          birthDate: undefined,
          gender: undefined,
        }),
      );
    });
    expect(
      await screen.findByText("'어머니' 프로필 정보를 저장했습니다."),
    ).toBeInTheDocument();
  });
});
