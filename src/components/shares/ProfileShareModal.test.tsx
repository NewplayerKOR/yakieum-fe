import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as profileService from '@/services/profile.service';
import type { ProfileSummary } from '@/services/profile.service';
import * as shareService from '@/services/share.service';
import * as userService from '@/services/user.service';
import { ProfileShareModal } from './ProfileShareModal';

function renderModal(profile: ProfileSummary, onOpenChange = vi.fn(), onFeedback = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <ProfileShareModal
            open
            onOpenChange={onOpenChange}
            profile={profile}
            onFeedback={onFeedback}
          />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfileShareModal 보호자 공유 관리', () => {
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
      userId: 2,
      email: 'caregiver@phillog.com',
      name: '김보호',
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
        myRole: 'VIEWER',
        isShared: true,
        ownerName: '홍길동',
        activeMedicationCount: 2,
      },
    ]);
  });

  it('OWNER가 공유 코드를 발급·복사하고 공유 대상자 권한 변경 및 회수를 수행한다', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    vi.spyOn(shareService, 'getProfileShares').mockResolvedValue([
      {
        shareId: 50,
        profileId: 12,
        sharedUserId: 2,
        sharedUserName: '김보호',
        sharedUserEmail: 'caregiver@phillog.com',
        inviteCode: null,
        inviteExpiresAt: null,
        shareRole: 'CAREGIVER_EDITOR',
        receiveMissedAlert: true,
        status: 'ACCEPTED',
      },
      {
        shareId: 53,
        profileId: 12,
        sharedUserId: null,
        sharedUserName: null,
        sharedUserEmail: null,
        inviteCode: 'PL-1111-2222',
        inviteExpiresAt: '2026-11-16T09:00:00+09:00',
        shareRole: 'VIEWER',
        receiveMissedAlert: true,
        status: 'PENDING',
      },
    ]);
    const inviteSpy = vi.spyOn(shareService, 'createShareInvite').mockResolvedValueOnce({
      shareId: 51,
      profileId: 12,
      inviteCode: 'PL-9F8A-2C4B',
      shareRole: 'VIEWER',
      receiveMissedAlert: false,
      inviteExpiresAt: '2026-11-14T09:00:00+09:00',
      status: 'PENDING',
    });
    const updateSpy = vi.spyOn(shareService, 'updateProfileShare').mockResolvedValueOnce({
      shareId: 50,
      profileId: 12,
      sharedUserId: 2,
      sharedUserName: '김보호',
      sharedUserEmail: 'caregiver@phillog.com',
      inviteCode: null,
      inviteExpiresAt: null,
      shareRole: 'VIEWER',
      receiveMissedAlert: true,
      status: 'ACCEPTED',
    });
    const deleteSpy = vi.spyOn(shareService, 'deleteProfileShare').mockResolvedValue(null);

    renderModal({
      profileId: 12,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      ageGroupWarningTarget: 'SENIOR',
      pregnantOrNursing: false,
      myRole: 'OWNER',
      isShared: false,
      activeMedicationCount: 2,
    });

    await screen.findByText('김보호');
    expect(screen.getByText('프로필 공유 코드 발급')).toBeInTheDocument();
    expect(screen.getByText('공유 대상자 및 대기 중인 코드')).toBeInTheDocument();
    expect(screen.getByText('공유 등록 대기')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '발급 취소' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('부여할 권한'), { target: { value: 'VIEWER' } });
    fireEvent.click(screen.getByLabelText('공유 대상자 미복용 케어 알림 기본 수신'));
    fireEvent.click(screen.getByRole('button', { name: '공유 코드 발급' }));

    await waitFor(() => {
      expect(inviteSpy).toHaveBeenCalledWith(12, {
        shareRole: 'VIEWER',
        receiveMissedAlert: false,
        validHours: 24,
      });
    });

    expect(await screen.findByText('PL-9F8A-2C4B')).toBeInTheDocument();
    expect(screen.getByText(/새로 발급된 공유 코드/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '코드 복사' }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('PL-9F8A-2C4B');
    });

    fireEvent.change(screen.getByLabelText('김보호 권한 변경'), { target: { value: 'VIEWER' } });
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 50, {
        shareRole: 'VIEWER',
        receiveMissedAlert: true,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: '권한 회수' }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(12, 50);
    });
  });

  it('VIEWER 공유 보호자는 공유 코드 발급/타인 권한 변경이 숨겨지고 본인 알림 수신만 수정할 수 있다', async () => {
    vi.spyOn(shareService, 'getProfileShares').mockResolvedValue([
      {
        shareId: 50,
        profileId: 12,
        sharedUserId: 2,
        sharedUserName: '김보호',
        sharedUserEmail: 'caregiver@phillog.com',
        inviteCode: null,
        inviteExpiresAt: null,
        shareRole: 'VIEWER',
        receiveMissedAlert: true,
        status: 'ACCEPTED',
      },
      {
        shareId: 52,
        profileId: 12,
        sharedUserId: 3,
        sharedUserName: '이간병',
        sharedUserEmail: 'other@phillog.com',
        inviteCode: null,
        inviteExpiresAt: null,
        shareRole: 'CAREGIVER_EDITOR',
        receiveMissedAlert: true,
        status: 'ACCEPTED',
      },
    ]);
    const updateSpy = vi.spyOn(shareService, 'updateProfileShare').mockResolvedValueOnce({
      shareId: 50,
      profileId: 12,
      sharedUserId: 2,
      sharedUserName: '김보호',
      sharedUserEmail: 'caregiver@phillog.com',
      inviteCode: null,
      inviteExpiresAt: null,
      shareRole: 'VIEWER',
      receiveMissedAlert: false,
      status: 'ACCEPTED',
    });

    renderModal({
      profileId: 12,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      ageGroupWarningTarget: 'SENIOR',
      pregnantOrNursing: false,
      myRole: 'VIEWER',
      isShared: true,
      ownerName: '홍길동',
      activeMedicationCount: 2,
    });

    await screen.findByText('김보호');
    expect(screen.queryByRole('button', { name: '공유 코드 발급' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('김보호 권한 변경')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '권한 회수' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '공유 나가기' })).toHaveLength(1);

    fireEvent.click(screen.getByLabelText('미복용 케어 알림 수신'));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 50, {
        receiveMissedAlert: false,
      });
    });
  });

  afterEach(() => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('오프라인 상태에서 공유 코드 발급 시도 시 비차단 안내 메시지를 노출하고 API를 호출하지 않는다', async () => {
    vi.spyOn(shareService, 'getProfileShares').mockResolvedValueOnce([]);
    const inviteSpy = vi.spyOn(shareService, 'createShareInvite');

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    renderModal({
      profileId: 10,
      name: '홍길동',
      relationship: 'SELF',
      birthDate: '1990-05-15',
      ageGroupWarningTarget: 'ADULT',
      pregnantOrNursing: false,
      myRole: 'OWNER',
      isShared: false,
      activeMedicationCount: 1,
    });

    expect(
      await screen.findByText(
        /오프라인 또는 서버 연결 대기 상태입니다\. 공유 코드 발급 및 공유 설정 변경 작업은 연결이 복구된 뒤 다시 시도해 주세요\./,
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '공유 코드 발급' }));

    expect(
      await screen.findByText(
        '현재 오프라인 상태여서 공유 코드 발급 작업을 진행할 수 없습니다. 입력 내용은 유지되며, 연결이 복구된 뒤 다시 시도해 주세요.',
      ),
    ).toBeInTheDocument();
    expect(inviteSpy).not.toHaveBeenCalled();
  });

  it('유효 시간 inputMode="numeric" 및 검증 실패 시 aria-invalid·aria-describedby를 연결한다', async () => {
    vi.spyOn(shareService, 'getProfileShares').mockResolvedValueOnce([]);

    renderModal({
      profileId: 10,
      name: '홍길동',
      relationship: 'SELF',
      birthDate: '1990-05-15',
      ageGroupWarningTarget: 'ADULT',
      pregnantOrNursing: false,
      myRole: 'OWNER',
      isShared: false,
      activeMedicationCount: 1,
    });

    const validHoursInput = await screen.findByLabelText('초대 코드 입력 가능 시간 (시간)');
    expect(validHoursInput).toHaveAttribute('inputmode', 'numeric');
    expect(
      screen.getByText(
        '상대방이 이 시간 안에 코드를 입력해야 연결됩니다. 한 번 연결된 공유는 직접 해제하기 전까지 계속 유지됩니다.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(validHoursInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '공유 코드 발급' }));

    await waitFor(() => {
      expect(validHoursInput).toHaveAttribute('aria-invalid', 'true');
      expect(validHoursInput).toHaveAttribute(
        'aria-describedby',
        'invite-valid-hours-help invite-valid-hours-error',
      );
      expect(document.getElementById('invite-valid-hours-error')).toHaveTextContent(
        '최소 1시간 이상이어야 합니다.',
      );
      expect(document.activeElement).toBe(validHoursInput);
    });
  });
});
