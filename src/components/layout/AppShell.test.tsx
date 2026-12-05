import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { TodayIntakeSection } from '@/components/intake/TodayIntakeSection';
import { AppShell } from '@/components/layout/AppShell';
import * as appBadge from '@/lib/app-badge';
import { AuthProvider } from '@/lib/auth';
import { resetSnapshotFallbackFlags } from '@/lib/offline-snapshots';
import * as pushNotifications from '@/lib/push-notifications';
import * as pwa from '@/lib/pwa';
import { ThemeProvider } from '@/lib/theme';
import * as authService from '@/services/auth.service';
import * as intakeService from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import * as notificationService from '@/services/notification.service';
import * as profileService from '@/services/profile.service';
import * as userService from '@/services/user.service';
import { ApiError, TransientErrorCode } from '@/types/error-codes';

describe('AppShell 연결 상태 배너 및 오프라인 스냅샷 폴백·온라인 복구', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetSnapshotFallbackFlags();
    pwa.resetPwaUpdateStateForTest();
  });

  afterEach(() => {
    resetSnapshotFallbackFlags();
    pwa.resetPwaUpdateStateForTest();
  });

  it('온라인 정상 상태에서는 배너를 숨기고, offline/스냅샷 폴백 시 배너를 표시한 뒤 online 복구 시 활성 쿼리를 재조회한다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const onLineSpy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-123',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-15T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-01-01',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValue({
      profileId: 10,
      ownerUserId: 1,
      name: '홍길동',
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
    });
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);

    const checklistInitial = {
      profileId: 10,
      profileName: '홍길동',
      date: '2026-11-15',
      summary: {
        totalCount: 1,
        takenCount: 0,
        pendingCount: 1,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 701,
          scheduleId: 301,
          medicationId: 201,
          medicationDisplayName: '아모잘탄정',
          medicationGroupName: '고혈압약',
          dosageAmount: 1,
          dosageUnit: 'TABLET' as const,
          timeSlot: 'MORNING' as const,
          mealTiming: 'AFTER_MEAL' as const,
          scheduledDateTime: '2026-11-15T08:00:00+09:00',
          status: 'PENDING' as const,
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    };
    const checklistUpdated = {
      ...checklistInitial,
      summary: {
        ...checklistInitial.summary,
        takenCount: 1,
        pendingCount: 0,
      },
      logs: [
        {
          ...checklistInitial.logs[0],
          status: 'TAKEN' as const,
        },
      ],
    };

    const getIntakeSpy = vi
      .spyOn(intakeService, 'getIntakeLogs')
      .mockResolvedValueOnce(checklistInitial)
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          code: TransientErrorCode.HTTP_503,
          message: 'Service Unavailable',
        }),
      )
      .mockResolvedValueOnce(checklistUpdated);

    render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route
                    path="/"
                    element={
                      <AppShell>
                        <TodayIntakeSection profileId={10} canEdit />
                      </AppShell>
                    }
                  />
                </Route>
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText('아모잘탄정')).toBeInTheDocument();

    const skipLink = screen.getByRole('link', { name: '본문으로 건너뛰기' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    const mainLandmark = screen.getByRole('main');
    expect(mainLandmark).toHaveAttribute('id', 'main-content');
    expect(mainLandmark).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('link', { name: '약이음' })).toHaveAttribute('href', '/');
    expect(screen.getByTestId('desktop-sidebar')).toHaveClass('hidden', 'lg:flex');
    expect(screen.getByTestId('app-header-inner')).toHaveClass('max-w-[1440px]');
    expect(mainLandmark).toHaveClass('max-w-[1440px]');
    expect(screen.getByRole('link', { name: '이용약관' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute('href', '/privacy');
    const primaryNav = screen.getByRole('navigation', { name: '주 메뉴' });
    for (const navLink of primaryNav.querySelectorAll('a')) {
      expect(navLink).toHaveClass('whitespace-nowrap');
    }
    const mobileThemeToggle = screen.getByRole('button', { name: /테마로 전환/ });
    expect(mobileThemeToggle).toHaveClass('md:hidden', 'min-h-11', 'min-w-11');
    const desktopThemeGroup = screen.getByRole('group', { name: '화면 테마 선택' });
    expect(desktopThemeGroup).toHaveClass('hidden', 'md:inline-flex');

    expect(
      screen.queryByText('오프라인/서버 연결 대기 모드 — 마지막 동기화 기준 복약 일정을 표시합니다'),
    ).not.toBeInTheDocument();

    // 503 일시 장애 발생 시 스냅샷 데이터로 폴백 유지 및 배너 노출
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['intake-logs', 10] });
    });

    await waitFor(() => {
      expect(
        screen.getByText('오프라인/서버 연결 대기 모드 — 마지막 동기화 기준 복약 일정을 표시합니다'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('아모잘탄정')).toBeInTheDocument();

    // 오프라인 전환 후 online 복구 시 활성 쿼리 자동 재조회 및 배너 해제
    onLineSpy.mockReturnValue(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });

    onLineSpy.mockReturnValue(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(getIntakeSpy).toHaveBeenCalledTimes(3);
      expect(
        screen.queryByText('오프라인/서버 연결 대기 모드 — 마지막 동기화 기준 복약 일정을 표시합니다'),
      ).not.toBeInTheDocument();
    });
    expect(invalidateSpy).toHaveBeenCalled();
  });

  it('Service Worker YAKIEUM_PUSH_RECEIVED 메시지 수신 시 실시간 배너 표시·쿼리 무효화·이동 및 닫기를 처리한다', async () => {
    const swListeners = new Set<(event: MessageEvent) => void>();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        addEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
          if (type === 'message') {
            swListeners.add(listener);
          }
        }),
        removeEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
          if (type === 'message') {
            swListeners.delete(listener);
          }
        }),
      },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-sw',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-27T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 10,
        name: '홍길동',
        relationship: 'SELF',
        birthDate: '1990-01-01',
        ageGroupWarningTarget: 'ADULT',
        pregnantOrNursing: false,
        profileImageUrl: null,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 1,
      },
    ]);
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue({
      unreadCount: 1,
      notifications: {
        content: [],
        page: 0,
        size: 1,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
      },
    });

    render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <AppShell>
                      <div>홈 콘텐츠</div>
                    </AppShell>
                  }
                />
                <Route
                  path="/profiles/:profileId/intake-logs"
                  element={
                    <AppShell>
                      <div>알림 대상 복약 화면</div>
                    </AppShell>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText('홈 콘텐츠')).toBeInTheDocument();
    expect(screen.queryByTestId('live-push-banner')).not.toBeInTheDocument();
    expect(swListeners.size).toBe(1);

    // 1. SW 푸시 메시지 수신 -> 배너 표시 및 notifications/dashboard 쿼리 무효화
    await act(async () => {
      for (const listener of swListeners) {
        listener(
          new MessageEvent('message', {
            data: {
              type: 'YAKIEUM_PUSH_RECEIVED',
              payload: {
                title: '복약 시간 알림',
                body: '어머니님의 [혈압약] 복용 시간입니다.',
                url: '/profiles/12/intake-logs',
                data: {
                  type: 'INTAKE_REMINDER',
                  profileId: 12,
                  intakeLogId: 1001,
                },
              },
            },
          }),
        );
      }
    });

    const banner = await screen.findByTestId('live-push-banner');
    expect(banner).toHaveTextContent('복약 시간 알림');
    expect(banner).toHaveTextContent('어머니님의 [혈압약] 복용 시간입니다.');
    expect(banner.parentElement).toHaveAttribute('role', 'status');
    expect(banner.parentElement).toHaveAttribute('aria-live', 'polite');

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['notifications'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard', 'today'] });

    // 2. 닫기 버튼 클릭 시 배너 해제
    fireEvent.click(screen.getByRole('button', { name: '실시간 알림 배너 닫기' }));
    expect(screen.queryByTestId('live-push-banner')).not.toBeInTheDocument();

    // 3. 다시 푸시 수신 후 [바로 보기] 클릭 시 대상 화면으로 이동 및 배너 해제
    await act(async () => {
      for (const listener of swListeners) {
        listener(
          new MessageEvent('message', {
            data: {
              type: 'YAKIEUM_PUSH_RECEIVED',
              payload: {
                title: '복약 시간 알림',
                body: '이동 테스트 알림',
                url: '/profiles/12/intake-logs',
                data: {
                  type: 'INTAKE_REMINDER',
                  profileId: 12,
                  intakeLogId: 1002,
                },
              },
            },
          }),
        );
      }
    });

    fireEvent.click(await screen.findByRole('button', { name: '바로 보기' }));
    expect(await screen.findByText('알림 대상 복약 화면')).toBeInTheDocument();
    expect(screen.queryByTestId('live-push-banner')).not.toBeInTheDocument();
  });

  it('unreadCount 동기화, meta.osNotification.ok=false OS 알림 차단 경고 병기 및 YAKIEUM_PUSH_SUBSCRIPTION_CHANGED 재동기화를 처리한다', async () => {
    const swListeners = new Set<(event: MessageEvent) => void>();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        addEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
          if (type === 'message') {
            swListeners.add(listener);
          }
        }),
        removeEventListener: vi.fn((type: string, listener: (event: MessageEvent) => void) => {
          if (type === 'message') {
            swListeners.delete(listener);
          }
        }),
      },
    });

    const syncBadgeSpy = vi.spyOn(appBadge, 'syncAppBadge').mockResolvedValue(true);
    const syncPushSpy = vi
      .spyOn(pushNotifications, 'syncExistingPushSubscription')
      .mockResolvedValue(null);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-p22',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-27T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([]);
    vi.spyOn(notificationService, 'getNotifications')
      .mockResolvedValueOnce({
        unreadCount: 3,
        notifications: {
          content: [],
          page: 0,
          size: 1,
          totalElements: 3,
          totalPages: 3,
          hasNext: true,
        },
      })
      .mockResolvedValueOnce({
        unreadCount: 0,
        notifications: {
          content: [],
          page: 0,
          size: 1,
          totalElements: 0,
          totalPages: 0,
          hasNext: false,
        },
      });

    render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <AppShell>
                      <div>홈 콘텐츠</div>
                    </AppShell>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText('홈 콘텐츠')).toBeInTheDocument();

    // 1. 서버 unreadCount(3)와 앱 아이콘 배지 자동 동기화
    await waitFor(() => {
      expect(syncBadgeSpy).toHaveBeenCalledWith(3);
    });

    // 부트스트랩 직후 호출 횟수 초기화
    syncPushSpy.mockClear();

    // 2. meta.osNotification.ok === false 수신 시 실시간 배너 내 OS 차단 경고 병기
    await act(async () => {
      for (const listener of swListeners) {
        listener(
          new MessageEvent('message', {
            data: {
              type: 'YAKIEUM_PUSH_RECEIVED',
              payload: {
                title: '[약이음] 알림 테스트',
                body: '테스트 알림입니다.',
                url: '/settings?tab=notifications',
                data: { type: 'TEST_NOTIFICATION' },
              },
              meta: {
                osNotification: {
                  ok: false,
                  error: 'Permission blocked',
                  activeCount: 0,
                },
              },
            },
          }),
        );
      }
    });

    const warning = await screen.findByTestId('live-push-os-warning');
    expect(warning).toHaveTextContent(/기기 OS 상단 알림바 표시에 실패했습니다/);

    // 3. 쿼리 재조회 후 unreadCount가 0이면 배지 0 동기화
    await waitFor(() => {
      expect(syncBadgeSpy).toHaveBeenCalledWith(0);
    });

    // 4. YAKIEUM_PUSH_SUBSCRIPTION_CHANGED 수신 시 syncExistingPushSubscription 즉시 호출
    await act(async () => {
      for (const listener of swListeners) {
        listener(
          new MessageEvent('message', {
            data: {
              type: 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED',
              payload: { resubscribed: true },
            },
          }),
        );
      }
    });

    await waitFor(() => {
      expect(syncPushSpy).toHaveBeenCalledWith({ pushEnabled: true });
    });
  });

  it('새 빌드 버전 감지 시 비차단 업데이트 안내 배너를 표시하고 [지금 업데이트] 및 닫기 동작을 처리한다', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ buildId: 'newer-build-999' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const applySpy = vi.spyOn(pwa, 'applyAppUpdate').mockResolvedValue(undefined);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-upd',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-27T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([]);
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue({
      unreadCount: 0,
      notifications: {
        content: [],
        page: 0,
        size: 1,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
      },
    });

    render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <AppShell>
                      <div>홈 콘텐츠</div>
                    </AppShell>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText('홈 콘텐츠')).toBeInTheDocument();
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();

    await act(async () => {
      await pwa.checkForAppUpdate({ force: true });
    });

    const banner = await screen.findByTestId('app-update-banner');
    expect(banner).toHaveTextContent('새 버전의 약이음이 준비되었습니다.');
    expect(banner.parentElement).toHaveAttribute('role', 'status');
    expect(banner.parentElement).toHaveAttribute('aria-live', 'polite');

    fireEvent.click(screen.getByRole('button', { name: '지금 업데이트' }));
    expect(applySpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '업데이트 안내 닫기' }));
    expect(screen.queryByTestId('app-update-banner')).not.toBeInTheDocument();
  });
});
