import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider, LAST_USER_STORAGE_KEY } from '@/lib/auth';
import { getAccessToken, setAccessToken } from '@/lib/auth-token';
import {
  OFFLINE_INTAKE_QUEUE_KEY,
  clearOfflineIntakeQueue,
  enqueueOfflineIntakeStatus,
} from '@/lib/offline-intake-queue';
import { buildSnapshotStorageKey, writeSnapshot } from '@/lib/offline-snapshots';
import * as pushNotifications from '@/lib/push-notifications';
import * as pwa from '@/lib/pwa';
import { ThemeProvider } from '@/lib/theme';
import * as authService from '@/services/auth.service';
import * as notificationService from '@/services/notification.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { SettingsPage } from './SettingsPage';

function renderSettings(initialEntry = '/settings') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/login" element={<div>로그인 이동</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('SettingsPage 4대 카테고리 전환, 내 정보 수정 및 계정/보안 관리', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    pwa.resetPwaUpdateStateForTest();
    setAccessToken('valid-token');
    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(notificationService, 'getNotificationPreferences').mockResolvedValue({
      pushEnabled: true,
      quietHoursEnabled: true,
      quietStartTime: '22:00:00',
      quietEndTime: '07:00:00',
      receiveIntakeReminder: true,
      receiveMissedAlert: true,
      receiveCaregiverTakenAlert: true,
      receiveLowStockAlert: true,
      timezone: 'Asia/Seoul',
    });
  });

  afterEach(() => {
    pwa.resetPwaUpdateStateForTest();
  });

  it('4대 카테고리(계정 · 프로필, 알림 · 방해 금지, 화면 · 앱 환경, 보안 · 계정 관리)를 클릭하면 선택된 카테고리 섹션만 표시된다', async () => {
    renderSettings();

    const tablist = screen.getByRole('tablist', { name: '설정 카테고리' });
    expect(tablist).toHaveClass('grid', 'grid-cols-2', 'md:grid-cols-4');

    const accountTab = screen.getByRole('tab', { name: /계정 · 프로필/ });
    const notificationsTab = screen.getByRole('tab', { name: /알림 · 방해 금지/ });
    const displayTab = screen.getByRole('tab', { name: /화면 · 앱 환경/ });
    const securityTab = screen.getByRole('tab', { name: /보안 · 계정 관리/ });

    // 1. 기본 선택: 계정 · 프로필
    expect(accountTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByLabelText('이름')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '프로필 관리 화면 열기' })).toBeInTheDocument();
    expect(screen.queryByText('이 기기에서 알림 받기')).not.toBeInTheDocument();
    expect(screen.queryByText('화면 테마 설정')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '회원탈퇴' })).not.toBeInTheDocument();

    // 2. 알림 · 방해 금지 전환
    fireEvent.click(notificationsTab);
    expect(notificationsTab).toHaveAttribute('aria-selected', 'true');
    expect(accountTab).toHaveAttribute('aria-selected', 'false');
    expect(await screen.findByText('이 기기에서 알림 받기')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: '알림 세부 설정 저장' })).toBeInTheDocument();
    expect(screen.queryByLabelText('이름')).not.toBeInTheDocument();

    // 3. 화면 · 앱 환경 전환
    fireEvent.click(displayTab);
    expect(displayTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('화면 테마 설정')).toBeInTheDocument();
    expect(screen.getByText('홈 화면에 앱 설치 (PWA)')).toBeInTheDocument();
    expect(screen.queryByText('이 기기에서 알림 받기')).not.toBeInTheDocument();

    // 4. 보안 · 계정 관리 전환
    fireEvent.click(securityTab);
    expect(securityTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByLabelText('현재 비밀번호')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '회원탈퇴' })).toBeInTheDocument();
    expect(screen.queryByText('화면 테마 설정')).not.toBeInTheDocument();
  });

  it('이름과 알림 설정을 수정하고 카테고리 전환 후에도 상태를 유지하며 PATCH /api/v1/users/me를 호출한다', async () => {
    const updateSpy = vi.spyOn(userService, 'updateMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동(보호자)',
      authProvider: 'LOCAL',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });

    renderSettings();

    const nameInput = await screen.findByLabelText('이름');
    await waitFor(() => {
      expect(nameInput).toHaveValue('홍길동');
    });

    fireEvent.change(nameInput, { target: { value: '홍길동(보호자)' } });
    fireEvent.click(screen.getByRole('tab', { name: /알림 · 방해 금지/ }));
    fireEvent.click(await screen.findByLabelText(/전체 복약·케어 알림 수신/));
    fireEvent.click(screen.getByRole('button', { name: '변경사항 저장' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        '내 정보 및 알림 설정이 저장되었습니다.',
      );
    });

    expect(updateSpy).toHaveBeenCalledWith({
      name: '홍길동(보호자)',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
    });
  });

  it('로그아웃 버튼 클릭 시 로그아웃 API 호출 후 /login으로 이동한다', async () => {
    const logoutSpy = vi.spyOn(authService, 'logout').mockResolvedValueOnce();

    renderSettings('/settings?tab=security');

    const logoutBtn = await screen.findByRole('button', { name: '로그아웃' });
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByText('로그인 이동')).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('브라우저 알림 권한 거부 상태 안내 및 기기 알림 켜기·끄기를 처리한다', async () => {
    vi.spyOn(pushNotifications, 'getPushEnvironmentStatus').mockReturnValue({
      supported: true,
      issue: 'supported',
      permission: 'denied',
      message: null,
    });
    vi.spyOn(pushNotifications, 'getActivePushSubscription').mockResolvedValue(null);

    const { unmount } = renderSettings('/settings?tab=notifications');
    expect(
      await screen.findByText(/브라우저 알림 권한이 차단되어 있습니다\./),
    ).toBeInTheDocument();
    unmount();

    vi.spyOn(pushNotifications, 'getPushEnvironmentStatus').mockReturnValue({
      supported: true,
      issue: 'supported',
      permission: 'granted',
      message: null,
    });
    const subscribeSpy = vi
      .spyOn(pushNotifications, 'subscribeWebPush')
      .mockResolvedValueOnce({
        subscriptionId: 701,
        endpoint: 'https://fcm.googleapis.com/fcm/send/1',
        active: true,
      });
    const unsubscribeSpy = vi
      .spyOn(pushNotifications, 'unsubscribeWebPush')
      .mockResolvedValueOnce(true);

    renderSettings('/settings?tab=notifications');

    expect(screen.getByText('이 기기에서 알림 받기')).toBeInTheDocument();
    const subscribeButton = await screen.findByRole('button', { name: '알림 켜기' });
    fireEvent.click(subscribeButton);

    await waitFor(() => {
      expect(subscribeSpy).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText('이 기기에서 복약 알림 및 보호자 케어 알림 받기를 활성화했습니다.'),
    ).toBeInTheDocument();

    const unsubscribeButton = await screen.findByRole('button', { name: '이 기기 알림 끄기' });
    fireEvent.click(unsubscribeButton);

    await waitFor(() => {
      expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('기기 알림 미지원 환경 안내 및 전체 알림 OFF 저장 시 기기 알림 해제를 호출한다', async () => {
    vi.spyOn(pushNotifications, 'getPushEnvironmentStatus').mockReturnValue({
      supported: false,
      issue: 'unsupported-browser',
      permission: 'unsupported',
      message:
        "현재 브라우저는 기기 알림을 지원하지 않습니다. iOS Safari에서는 '홈 화면에 추가' 후 설치된 앱에서 알림을 켤 수 있습니다.",
    });
    vi.spyOn(pushNotifications, 'getActivePushSubscription').mockResolvedValue(null);
    const updateSpy = vi.spyOn(userService, 'updateMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    const unsubscribeSpy = vi
      .spyOn(pushNotifications, 'unsubscribeWebPush')
      .mockResolvedValueOnce(true);

    renderSettings('/settings?tab=notifications');

    expect(
      await screen.findByText(/현재 브라우저는 기기 알림을 지원하지 않습니다\./),
    ).toBeInTheDocument();

    const masterToggle = await screen.findByLabelText(/전체 복약·케어 알림 수신/);
    await waitFor(() => {
      expect(masterToggle).toBeChecked();
    });

    fireEvent.click(masterToggle);
    fireEvent.click(screen.getByRole('button', { name: '변경사항 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('프로필 관리 이동 링크는 중첩 버튼 없이 렌더링되고 로그아웃 버튼은 중복 클릭을 방지한다', async () => {
    let resolveLogout: () => void = () => {};
    const logoutSpy = vi.spyOn(authService, 'logout').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveLogout = resolve;
        }),
    );

    renderSettings();
    await screen.findByLabelText('이름');

    const profileLink = screen.getByRole('link', { name: '프로필 관리 화면 열기' });
    expect(profileLink).toHaveAttribute('href', '/profiles');
    expect(profileLink.querySelector('button')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /보안 · 계정 관리/ }));
    const logoutButton = await screen.findByRole('button', { name: '로그아웃' });
    fireEvent.click(logoutButton);
    fireEvent.click(logoutButton);

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      const busyButton = screen.getByRole('button', { name: '로그아웃 중...' });
      expect(busyButton).toBeDisabled();
      expect(busyButton).toHaveAttribute('aria-busy', 'true');
    });

    resolveLogout();
    await waitFor(() => {
      expect(screen.getByText('로그인 이동')).toBeInTheDocument();
    });
  });

  it('LOCAL 계정은 비밀번호 변경 유효성 검증·에러 매핑 및 정상 변경을 처리한다', async () => {
    const changePwSpy = vi
      .spyOn(userService, 'changeMyPassword')
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: ErrorCode.USER_PASSWORD_MISMATCH,
          message: 'mismatch',
        }),
      )
      .mockResolvedValueOnce(null);

    renderSettings('/settings?tab=security');

    const currentInput = await screen.findByLabelText('현재 비밀번호');
    const newInput = screen.getByLabelText('새 비밀번호');
    const confirmInput = screen.getByLabelText('새 비밀번호 확인');

    for (const label of ['현재 비밀번호 표시', '새 비밀번호 표시', '새 비밀번호 확인 표시']) {
      const toggleBtn = screen.getByRole('button', { name: label });
      expect(toggleBtn).toHaveClass('min-h-11', 'min-w-11');
    }

    // 공백 포함 및 확인 불일치 유효성 검증
    fireEvent.change(currentInput, { target: { value: 'OldPass123!' } });
    fireEvent.change(newInput, { target: { value: 'New Pass123!' } });
    fireEvent.change(confirmInput, { target: { value: 'Different123!' } });
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));

    expect(
      await screen.findByText('새 비밀번호에는 공백을 포함할 수 없습니다.'),
    ).toBeInTheDocument();
    expect(screen.getByText('새 비밀번호와 일치하지 않습니다.')).toBeInTheDocument();
    expect(changePwSpy).not.toHaveBeenCalled();

    // 현재 비밀번호 불일치 서버 에러 표시
    fireEvent.change(newInput, { target: { value: 'NewPass456!' } });
    fireEvent.change(confirmInput, { target: { value: 'NewPass456!' } });
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('현재 비밀번호가 일치하지 않습니다.');
    expect(changePwSpy).toHaveBeenCalledTimes(1);

    // 정상 변경 성공 및 입력 초기화
    fireEvent.change(currentInput, { target: { value: 'CorrectPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 변경' }));

    expect(await screen.findByRole('status')).toHaveTextContent('비밀번호가 변경되었습니다.');
    expect(changePwSpy).toHaveBeenLastCalledWith({
      currentPassword: 'CorrectPass123!',
      newPassword: 'NewPass456!',
    });
    expect(currentInput).toHaveValue('');
    expect(newInput).toHaveValue('');
    expect(confirmInput).toHaveValue('');
  });

  it('LOCAL 회원탈퇴 확인 모달은 취소 버튼에 초기 포커스를 두고 탈퇴 완료 시 기기 알림 해제·세션/스냅샷/큐 정리 후 /login으로 이동한다', async () => {
    clearOfflineIntakeQueue();
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '10');
    const snapshotKey = buildSnapshotStorageKey({ userId: 1, resource: 'profiles' });
    writeSnapshot(snapshotKey, []);
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 10, logId: 501, status: 'TAKEN' });

    const unsubscribeSpy = vi
      .spyOn(pushNotifications, 'unsubscribeWebPush')
      .mockResolvedValueOnce(true);
    const deleteSpy = vi.spyOn(userService, 'deleteMyAccount').mockResolvedValueOnce(null);

    renderSettings('/settings?tab=security');
    await screen.findByLabelText('현재 비밀번호');

    fireEvent.click(screen.getByRole('button', { name: '회원탈퇴' }));

    const cancelButton = await screen.findByRole('button', { name: '취소' });
    expect(cancelButton).toHaveAttribute('data-autofocus', 'true');
    expect(document.activeElement).toBe(cancelButton);
    expect(screen.getByText(/즉시 물리 삭제 \(복구 불가\)/)).toBeInTheDocument();
    expect(screen.getByText(/익명 보존/)).toBeInTheDocument();

    const deletePasswordInput = screen.getByLabelText('현재 비밀번호 확인');
    expect(screen.getByRole('button', { name: '비밀번호 표시' })).toHaveClass(
      'min-h-11',
      'min-w-11',
    );
    fireEvent.change(deletePasswordInput, { target: { value: 'MyPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: '영구 탈퇴' }));

    await waitFor(() => {
      expect(screen.getByText('로그인 이동')).toBeInTheDocument();
    });
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledWith({ currentPassword: 'MyPass123!' });
    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem(LAST_USER_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(snapshotKey)).toBeNull();
    expect(localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY)).toBeNull();
  });

  it('소셜 로그인 계정은 비밀번호 변경 안내를 표시하고 확인 동의 후 회원탈퇴를 처리한다', async () => {
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 2,
      email: 'kakao@yakieum.com',
      name: '김소셜',
      authProvider: 'KAKAO',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    const unsubscribeSpy = vi
      .spyOn(pushNotifications, 'unsubscribeWebPush')
      .mockResolvedValueOnce(false);
    const deleteSpy = vi.spyOn(userService, 'deleteMyAccount').mockResolvedValueOnce(null);

    renderSettings('/settings?tab=security');

    expect(
      await screen.findByText(/소셜 로그인\(KAKAO\) 계정은 해당 서비스에서 비밀번호를 관리하므로/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('현재 비밀번호')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '회원탈퇴' }));
    fireEvent.click(screen.getByRole('button', { name: '영구 탈퇴' }));
    expect(
      await screen.findByText('탈퇴 안내 사항을 확인하고 동의해 주세요.'),
    ).toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/회원탈퇴에 동의합니다/));
    fireEvent.click(screen.getByRole('button', { name: '영구 탈퇴' }));

    await waitFor(() => {
      expect(screen.getByText('로그인 이동')).toBeInTheDocument();
    });
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledWith({});
  });

  it('알림 세부 설정에서 방해 금지 동일 시각을 차단하고 자정 경계(22:00~07:00)와 4종 수신 토글을 저장한다', async () => {
    vi.spyOn(notificationService, 'getNotificationPreferences').mockResolvedValue({
      pushEnabled: true,
      quietHoursEnabled: true,
      quietStartTime: '22:00:00',
      quietEndTime: '22:00:00',
      receiveIntakeReminder: true,
      receiveMissedAlert: true,
      receiveCaregiverTakenAlert: true,
      receiveLowStockAlert: true,
      timezone: 'Asia/Seoul',
    });

    const updatePrefsSpy = vi
      .spyOn(notificationService, 'updateNotificationPreferences')
      .mockResolvedValue({
        pushEnabled: true,
        quietHoursEnabled: true,
        quietStartTime: '22:00:00',
        quietEndTime: '07:00:00',
        receiveIntakeReminder: true,
        receiveMissedAlert: true,
        receiveCaregiverTakenAlert: false,
        receiveLowStockAlert: true,
        timezone: 'Asia/Seoul',
      });

    renderSettings('/settings?tab=notifications');

    const savePrefsBtn = await screen.findByRole('button', { name: '알림 세부 설정 저장' });
    fireEvent.click(savePrefsBtn);
    expect(
      await screen.findByText('방해 금지 시작 시각과 종료 시각은 서로 다르게 설정해 주세요.'),
    ).toBeInTheDocument();
    expect(updatePrefsSpy).not.toHaveBeenCalled();

    // 종료 시각을 오전 7시로 변경해 자정 경계(22:00~07:00) 구성
    fireEvent.click(screen.getByLabelText('방해 금지 종료 시각'));
    const quietEndPanel = screen.getByRole('dialog', { name: '방해 금지 종료 시각 시각 선택' });
    fireEvent.click(within(quietEndPanel).getByRole('button', { name: '오전' }));
    fireEvent.click(within(quietEndPanel).getByRole('option', { name: '7시' }));
    fireEvent.click(within(quietEndPanel).getByRole('button', { name: '적용' }));

    fireEvent.click(screen.getByLabelText(/가족 대리 복약 완료 알림/));
    fireEvent.click(savePrefsBtn);

    await waitFor(() => {
      expect(updatePrefsSpy).toHaveBeenCalledWith({
        quietHoursEnabled: true,
        quietStartTime: '22:00',
        quietEndTime: '07:00',
        receiveIntakeReminder: true,
        receiveMissedAlert: true,
        receiveCaregiverTakenAlert: false,
        receiveLowStockAlert: true,
      });
    });
    expect(
      await screen.findByText('알림 세부 설정 및 방해 금지 시간이 저장되었습니다.'),
    ).toBeInTheDocument();
  });

  it('기기 알림 활성 시 [테스트 알림 보내기] 성공·VAPID 미설정·만료 실패·429 오류 진단 및 OS 안내를 표시한다', async () => {
    vi.spyOn(pushNotifications, 'getPushEnvironmentStatus').mockReturnValue({
      supported: true,
      issue: 'supported',
      permission: 'granted',
      message: null,
    });
    vi.spyOn(pushNotifications, 'getActivePushSubscription').mockResolvedValue({
      endpoint: 'https://fcm.googleapis.com/fcm/send/active',
    } as PushSubscription);

    const testPushSpy = vi
      .spyOn(notificationService, 'sendTestNotification')
      .mockResolvedValueOnce({
        vapidEnabled: true,
        pushEnabled: true,
        quietHoursActive: true,
        activeSubscriptionCount: 1,
        sentCount: 1,
        failedCount: 0,
        goneCount: 1,
      })
      .mockResolvedValueOnce({
        vapidEnabled: false,
        pushEnabled: true,
        quietHoursActive: false,
        activeSubscriptionCount: 1,
        sentCount: 0,
        failedCount: 0,
        goneCount: 0,
      })
      .mockResolvedValueOnce({
        vapidEnabled: true,
        pushEnabled: true,
        quietHoursActive: false,
        activeSubscriptionCount: 0,
        sentCount: 0,
        failedCount: 0,
        goneCount: 1,
      })
      .mockRejectedValueOnce(
        new ApiError({
          status: 429,
          code: 'COMMON_TOO_MANY_REQUESTS',
          message: 'Too Many Requests',
          retryAfterSeconds: 30,
        }),
      );

    renderSettings('/settings?tab=notifications');

    // 플랫폼별 OS 안내 문구 노출 확인
    expect(await screen.findByText('기기별 알림 수신 안내')).toBeInTheDocument();
    expect(screen.getByText(/홈 화면에 추가/)).toBeInTheDocument();
    expect(screen.getByText(/방해 금지 모드\(집중 모드\)/)).toBeInTheDocument();

    const testButton = await screen.findByRole('button', { name: '테스트 알림 보내기' });

    // 1. 성공 + 방해 금지 중 즉시 발송 + 만료 구독 정리 안내
    fireEvent.click(testButton);
    expect(
      await screen.findByText(
        /활성 기기 1대로 테스트 알림을 발송했습니다\. 방해 금지 시간대이지만 테스트 알림은 즉시 전송됩니다\. 만료된 구독 1건은 자동 정리되었습니다\./,
      ),
    ).toBeInTheDocument();

    // 2. 서버 VAPID 미설정 진단 오류
    fireEvent.click(testButton);
    expect(
      await screen.findByText(
        '서버의 Web Push(VAPID) 설정이 비활성화되어 테스트 알림을 발송할 수 없습니다.',
      ),
    ).toBeInTheDocument();

    // 3. 만료 구독만 존재해 발송 실패(goneCount > 0, sentCount === 0)
    fireEvent.click(testButton);
    expect(
      await screen.findByText(/만료된 기기 구독 1건이 감지되어 비활성화되었습니다/),
    ).toBeInTheDocument();

    // 4. 429 Rate Limit 안내
    fireEvent.click(testButton);
    expect(
      await screen.findByText(
        /요청이 너무 많습니다\. 30초 후 다시 시도해 주세요\. \(테스트 알림은 분당 최대 5회까지 발송할 수 있습니다\.\)/,
      ),
    ).toBeInTheDocument();

    expect(testPushSpy).toHaveBeenCalledTimes(4);
  });

  it('현재 기기 푸시 진단 요약 배지(토큰·경로 비노출), 오프라인 [이 기기 OS 알림창 직접 점검] 및 Android One UI·iOS 단계 안내를 렌더링한다', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.spyOn(pushNotifications, 'getPushEnvironmentStatus').mockReturnValue({
      supported: true,
      issue: 'supported',
      permission: 'granted',
      message: null,
    });
    vi.spyOn(pushNotifications, 'getActivePushSubscription').mockResolvedValue({
      endpoint: 'https://fcm.googleapis.com/fcm/send/SECRET_TOKEN_SHOULD_NOT_RENDER',
    } as PushSubscription);
    vi.spyOn(pushNotifications, 'getPushDiagnostics').mockResolvedValue({
      platformHint: 'android-samsung',
      isStandalone: true,
      permission: 'granted',
      serviceWorkerActive: true,
      hasSubscription: true,
      subscriptionEndpointHost: 'fcm.googleapis.com',
      appBadgeSupported: true,
    });
    const localTestSpy = vi
      .spyOn(pushNotifications, 'sendLocalOsNotificationTest')
      .mockResolvedValueOnce({
        ok: true,
        permission: 'granted',
        activeCount: 1,
        message: '기기 로컬 OS 알림창을 호출했습니다 (활성 알림 1건 확인).',
      })
      .mockResolvedValueOnce({
        ok: false,
        permission: 'granted',
        activeCount: 0,
        message: '기기 OS 알림창 표시에 실패했습니다.',
      });

    const { container } = renderSettings('/settings?tab=notifications');

    // 1. 기기 푸시 진단 요약 배지 및 민감 토큰/경로 비노출 검증
    const diagnosticsBox = await screen.findByTestId('push-diagnostics-summary');
    expect(diagnosticsBox).toHaveTextContent('Android · 삼성 인터넷');
    expect(diagnosticsBox).toHaveTextContent('홈 화면 앱(PWA)');
    expect(diagnosticsBox).toHaveTextContent('권한: 허용');
    expect(diagnosticsBox).toHaveTextContent('fcm.googleapis.com');
    expect(diagnosticsBox).toHaveTextContent('아이콘 배지: 지원');
    expect(container.textContent).not.toContain('SECRET_TOKEN_SHOULD_NOT_RENDER');
    expect(container.textContent).not.toContain('/fcm/send');

    // 2. Android One UI · Chrome 및 iOS Safari 단계 안내 확인 (summary 내 heading 없음)
    expect(screen.getByText(/One UI 알림 카테고리\(사이트\) 팝업 허용/)).toBeInTheDocument();
    expect(screen.getByText(/배터리 제한 없음 · 절전 예외 앱 등록/)).toBeInTheDocument();
    expect(screen.getByText(/Android Chrome 앱 설치 권장/)).toBeInTheDocument();
    expect(screen.getByText(/홈 화면에 추가/)).toBeInTheDocument();
    for (const summary of container.querySelectorAll('.settings-guide-accordion > summary')) {
      expect(summary.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    }

    // 3. 오프라인 상태에서도 [기기 알림창 점검] 실행 허용 및 성공/실패 피드백
    const localOsBtn = await screen.findByRole('button', { name: '기기 알림창 점검' });
    expect(localOsBtn).toHaveClass('min-h-12');

    fireEvent.click(localOsBtn);
    expect(await screen.findByTestId('local-os-test-feedback')).toHaveTextContent(
      '기기 로컬 OS 알림창을 호출했습니다 (활성 알림 1건 확인).',
    );

    fireEvent.click(localOsBtn);
    expect(await screen.findByTestId('local-os-test-feedback')).toHaveTextContent(
      '기기 OS 알림창 표시에 실패했습니다.',
    );
    expect(localTestSpy).toHaveBeenCalledTimes(2);
  });

  it('화면 · 앱 환경 탭에서 앱 버전 확인([최신 버전 확인]) 및 [앱 캐시 새로고침](오프라인 가드 포함)을 처리한다', async () => {
    const currentId = pwa.getCurrentAppBuildId();
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ buildId: currentId }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ buildId: 'new-build-v2' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    const applySpy = vi.spyOn(pwa, 'applyAppUpdate').mockResolvedValue(undefined);

    renderSettings('/settings?tab=display');

    expect(await screen.findByText('앱 버전 · 업데이트 관리')).toBeInTheDocument();
    expect(screen.getByText(currentId)).toBeInTheDocument();

    // 1. 최신 버전일 때 안내
    const checkBtn = screen.getByRole('button', { name: '최신 버전 확인' });
    fireEvent.click(checkBtn);
    expect(await screen.findByTestId('app-update-check-feedback')).toHaveTextContent(
      '현재 최신 버전의 약이음을 사용 중입니다.',
    );

    // 2. 새 버전 감지 시 안내 및 [지금 업데이트] 노출
    fireEvent.click(checkBtn);
    expect(await screen.findByTestId('app-update-check-feedback')).toHaveTextContent(
      '새 버전의 약이음이 준비되었습니다.',
    );
    const updateNowBtn = await screen.findByRole('button', { name: '지금 업데이트' });
    fireEvent.click(updateNowBtn);
    expect(applySpy).toHaveBeenCalledTimes(1);

    // 3. 온라인 [앱 캐시 새로고침] -> clearCaches: true 호출
    const clearCacheBtn = screen.getByRole('button', { name: '앱 캐시 새로고침' });
    fireEvent.click(clearCacheBtn);
    expect(applySpy).toHaveBeenLastCalledWith({ clearCaches: true });

    // 4. 오프라인 [앱 캐시 새로고침] 차단 (오프라인 App Shell 보존)
    onLineSpy.mockReturnValue(false);
    fireEvent.click(clearCacheBtn);
    expect(await screen.findByTestId('app-update-check-feedback')).toHaveTextContent(
      /현재 오프라인 상태여서 앱 캐시 새로고침 작업을 진행할 수 없습니다/,
    );
    expect(applySpy).toHaveBeenCalledTimes(2);
  });
});
