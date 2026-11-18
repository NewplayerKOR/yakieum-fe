import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import { setAccessToken } from '@/lib/auth-token';
import { ThemeProvider } from '@/lib/theme';
import * as authService from '@/services/auth.service';
import * as pushNotifications from '@/lib/push-notifications';
import * as userService from '@/services/user.service';
import { SettingsPage } from './SettingsPage';

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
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

describe('SettingsPage 내 정보 수정 및 로그아웃', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    setAccessToken('valid-token');
    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'valid-token',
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
  });

  it('이름과 알림 설정을 수정하고 PATCH /api/v1/users/me를 호출한다', async () => {
    const updateSpy = vi.spyOn(userService, 'updateMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@phillog.com',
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
    fireEvent.click(screen.getByLabelText(/전체 복약·케어 알림 수신/));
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

    renderSettings();

    await screen.findByLabelText('이름');
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));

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

    const { unmount } = renderSettings();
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

    renderSettings();

    expect(screen.getByText('이 기기에서 알림 받기')).toBeInTheDocument();
    const subscribeButton = await screen.findByRole('button', { name: '이 기기 알림 켜기' });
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
      email: 'user@phillog.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    const unsubscribeSpy = vi
      .spyOn(pushNotifications, 'unsubscribeWebPush')
      .mockResolvedValueOnce(true);

    renderSettings();

    expect(
      await screen.findByText(/현재 브라우저는 기기 알림을 지원하지 않습니다\./),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByLabelText('이름')).toHaveValue('홍길동');
    });

    fireEvent.click(screen.getByLabelText(/전체 복약·케어 알림 수신/));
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

    const logoutButton = screen.getByRole('button', { name: '로그아웃' });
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
});
