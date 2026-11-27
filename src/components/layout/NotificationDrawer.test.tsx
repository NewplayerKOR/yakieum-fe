import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/layout/AppShell';
import * as appBadge from '@/lib/app-badge';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { resetTopLayerFeatureCacheForTest } from '@/lib/top-layer';
import * as authService from '@/services/auth.service';
import * as notificationService from '@/services/notification.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';

function renderShellWithDrawer() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route
                path="/"
                element={
                  <AppShell>
                    <div>홈 화면</div>
                  </AppShell>
                }
              />
              <Route
                path="/profiles/:profileId/medications"
                element={<div>프로필 약물 화면</div>}
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('AppShell Bell 버튼 및 NotificationDrawer 인앱 알림 이력함', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetTopLayerFeatureCacheForTest();
    localStorage.clear();
    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-1',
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
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([]);
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
  });

  it('미읽음 수가 100건 이상이면 99+ 배지를 표시하고 네이티브 dialog(수동 role/aria-modal 없음)로 열려 필터·읽음·딥링크·더보기를 처리한다', async () => {
    const getNotificationsSpy = vi
      .spyOn(notificationService, 'getNotifications')
      .mockImplementation(async (params) => {
        if (params?.size === 1) {
          return {
            unreadCount: 120,
            notifications: {
              content: [],
              page: 0,
              size: 1,
              totalElements: 120,
              totalPages: 120,
              hasNext: true,
            },
          };
        }
        if (params?.page === 1) {
          return {
            unreadCount: 2,
            notifications: {
              content: [
                {
                  notificationId: 9002,
                  profileId: 12,
                  notificationType: 'INTAKE_REMINDER',
                  title: '두 번째 페이지 알림',
                  body: '아침 약 복용 시간입니다.',
                  url: '/profiles/12/intake-logs',
                  payload: { type: 'INTAKE_REMINDER', profileId: 12, intakeLogId: 1001 },
                  read: true,
                  readAt: '2026-11-19T08:05:00+09:00',
                  createdAt: '2026-11-19T08:00:00+09:00',
                },
              ],
              page: 1,
              size: 20,
              totalElements: 2,
              totalPages: 2,
              hasNext: false,
            },
          };
        }
        return {
          unreadCount: params?.unreadOnly ? 1 : 2,
          notifications: {
            content: [
              {
                notificationId: 9001,
                profileId: 12,
                notificationType: 'LOW_STOCK_ALERT',
                title: '약물 소진 임박 알림',
                body: '어머니님의 혈압약 잔여량이 2일분 남았습니다.',
                url: '/profiles/12/medications',
                payload: {
                  type: 'LOW_STOCK_ALERT',
                  profileId: 12,
                  medicationId: 201,
                  daysRemaining: 2,
                },
                read: false,
                readAt: null,
                createdAt: '2026-11-19T10:00:00+09:00',
              },
            ],
            page: 0,
            size: 20,
            totalElements: 2,
            totalPages: 2,
            hasNext: true,
          },
        };
      });

    const markReadSpy = vi.spyOn(notificationService, 'markNotificationAsRead').mockResolvedValue({
      notificationId: 9001,
      read: true,
      readAt: '2026-11-19T10:10:00+09:00',
    });
    const markAllSpy = vi
      .spyOn(notificationService, 'markAllNotificationsAsRead')
      .mockResolvedValue({ updatedCount: 2 });

    renderShellWithDrawer();

    expect(await screen.findByTestId('notification-unread-badge')).toHaveTextContent('99+');

    const bellButton = screen.getByRole('button', { name: /알림 이력함 열기/ });
    expect(bellButton).toHaveAttribute('aria-controls', 'notification-drawer');
    expect(bellButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(bellButton);
    expect(bellButton).toHaveAttribute('aria-expanded', 'true');

    const dialogEl = document.getElementById('notification-drawer');
    expect(dialogEl?.tagName).toBe('DIALOG');
    expect(dialogEl).not.toHaveAttribute('role');
    expect(dialogEl).not.toHaveAttribute('aria-modal');
    expect(dialogEl).toHaveAttribute('closedby', 'any');

    const heading = screen.getByRole('heading', { level: 2, name: '알림 이력함' });
    expect(heading.className).not.toContain('truncate');
    expect(heading).toHaveClass('min-w-0', 'break-words');

    const scrollBody = screen.getByTestId('notification-drawer-scroll-body');
    expect(scrollBody.style.paddingBottom).toContain('safe-area-inset-bottom');

    expect(await screen.findByText('약물 소진 임박 알림')).toBeInTheDocument();

    // 더보기 페이지네이션 검증
    fireEvent.click(screen.getByRole('button', { name: '더보기' }));
    expect(await screen.findByText('두 번째 페이지 알림')).toBeInTheDocument();

    // 미읽음 필터 전환 검증
    fireEvent.click(screen.getByRole('button', { name: '미읽음' }));
    await waitFor(() => {
      expect(getNotificationsSpy).toHaveBeenCalledWith(
        expect.objectContaining({ unreadOnly: true, page: 0 }),
      );
    });

    // 단건 클릭 시 읽음 처리 및 딥링크 라우팅
    fireEvent.click(screen.getByText('약물 소진 임박 알림'));
    await waitFor(() => {
      expect(markReadSpy).toHaveBeenCalledWith(9001);
      expect(screen.getByText('프로필 약물 화면')).toBeInTheDocument();
    });
    expect(markAllSpy).not.toHaveBeenCalled();
  });

  it('모두 읽음 클릭 시 응답 전 0ms로 미읽음 수와 앱 배지를 0으로 반영하고, 서버 500 실패 시 이전 상태로 롤백한다', async () => {
    const badgeSpy = vi.spyOn(appBadge, 'syncAppBadge').mockResolvedValue(true);
    vi.spyOn(notificationService, 'getNotifications').mockImplementation(async (params) => ({
      unreadCount: 3,
      notifications: {
        content:
          params?.size === 1
            ? []
            : [
                {
                  notificationId: 9101,
                  profileId: 12,
                  notificationType: 'INTAKE_REMINDER',
                  title: '아침 복약 알림',
                  body: '혈압약 복용 시각입니다.',
                  url: '/profiles/12/intake-logs',
                  payload: null,
                  read: false,
                  readAt: null,
                  createdAt: '2026-11-27T08:00:00+09:00',
                },
              ],
        page: 0,
        size: params?.size ?? 20,
        totalElements: 3,
        totalPages: 1,
        hasNext: false,
      },
    }));

    let rejectReadAll: (reason?: unknown) => void = () => {};
    vi.spyOn(notificationService, 'markAllNotificationsAsRead').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectReadAll = reject;
        }),
    );

    renderShellWithDrawer();
    expect(await screen.findByTestId('notification-unread-badge')).toHaveTextContent('3');

    fireEvent.click(screen.getByRole('button', { name: /알림 이력함 열기/ }));
    expect(await screen.findByText('아침 복약 알림')).toBeInTheDocument();

    // 모두 읽음 클릭 직후(응답 전 0ms): 배지 제거 + syncAppBadge(0) 호출
    fireEvent.click(screen.getByRole('button', { name: '모두 읽음' }));
    await waitFor(() => {
      expect(screen.queryByTestId('notification-unread-badge')).not.toBeInTheDocument();
    });
    expect(badgeSpy).toHaveBeenCalledWith(0);

    // 서버 500 실패 시 미읽음 배지 3 및 syncAppBadge(3) 복원 + 오류 안내
    rejectReadAll(new Error('서버 500 오류'));

    expect(await screen.findByTestId('notification-unread-badge')).toHaveTextContent('3');
    expect(badgeSpy).toHaveBeenLastCalledWith(3);
    expect(screen.getByRole('alert')).toHaveTextContent('서버 500 오류');
  });

  it('Top-Layer 퇴장(overlay) 미지원 환경에서 cancel(Esc) 시 data-closing과 getAnimations 완료 대기 후 닫힌다', async () => {
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue({
      unreadCount: 0,
      notifications: {
        content: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
      },
    });

    const originalCss = window.CSS;
    Object.defineProperty(window, 'CSS', {
      configurable: true,
      writable: true,
      value: { supports: vi.fn(() => false) },
    });

    try {
      renderShellWithDrawer();
      const bellButton = await screen.findByRole('button', { name: /알림 이력함 열기/ });
      fireEvent.click(bellButton);

      const dialogEl = document.getElementById('notification-drawer') as HTMLDialogElement;
      expect(dialogEl).toHaveAttribute('open');

      let resolveFinished: () => void = () => {};
      const finishedPromise = new Promise<void>((resolve) => {
        resolveFinished = resolve;
      });
      dialogEl.getAnimations = vi.fn(() => [{ finished: finishedPromise } as unknown as Animation]);

      const cancelEvent = new Event('cancel', { cancelable: true });
      act(() => {
        dialogEl.dispatchEvent(cancelEvent);
      });

      expect(cancelEvent.defaultPrevented).toBe(true);
      expect(dialogEl).toHaveAttribute('data-closing', '');
      expect(dialogEl).toHaveAttribute('open');

      await act(async () => {
        resolveFinished();
        await finishedPromise;
      });

      await waitFor(() => {
        expect(dialogEl).not.toHaveAttribute('open');
        expect(dialogEl).not.toHaveAttribute('data-closing');
      });
    } finally {
      Object.defineProperty(window, 'CSS', {
        configurable: true,
        writable: true,
        value: originalCss,
      });
    }
  });
});
