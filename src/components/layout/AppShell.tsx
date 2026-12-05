import { QueryClientContext, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  Pill,
  RefreshCw,
  Settings,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  NOTIFICATION_DRAWER_ID,
  NotificationDrawer,
} from '@/components/layout/NotificationDrawer';
import { ProfileSwitcher } from '@/components/layout/ProfileSwitcher';
import { syncAppBadge } from '@/lib/app-badge';
import { useOptionalAuth } from '@/lib/auth';
import {
  resolveQueueUserScope,
  useOfflineIntakeAutoSync,
} from '@/lib/offline-intake-queue';
import {
  isSnapshotFallbackActive,
  resetSnapshotFallbackFlags,
  subscribeSnapshotFallback,
} from '@/lib/offline-snapshots';
import * as pushNotifications from '@/lib/push-notifications';
import * as pwa from '@/lib/pwa';
import { cn } from '@/lib/utils';
import { runViewTransition } from '@/lib/view-transitions';
import * as notificationService from '@/services/notification.service';
import {
  buildNotificationTargetPath,
  type InAppNotificationPayload,
} from '@/services/notification.service';

const OFFLINE_BANNER_MESSAGE =
  '오프라인/서버 연결 대기 모드 — 마지막 동기화 기준 복약 일정을 표시합니다';
const PUSH_RECEIVED_MESSAGE_TYPE = 'YAKIEUM_PUSH_RECEIVED';
const PUSH_SUBSCRIPTION_CHANGED_MESSAGE_TYPE = 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED';
const OS_NOTIFICATION_BLOCKED_WARNING =
  '기기 OS 상단 알림바 표시에 실패했습니다. 설정 → 알림에서 브라우저·웹앱 알림 허용 상태를 확인해 주세요.';

interface LivePushBannerState {
  title: string;
  body: string;
  targetPath: string;
  osNotificationWarning: string | null;
}

interface SwPushReceivedMessage {
  type?: unknown;
  payload?: {
    title?: unknown;
    body?: unknown;
    url?: unknown;
    data?: InAppNotificationPayload | null;
  } | null;
  meta?: {
    osNotification?: {
      ok?: unknown;
      error?: unknown;
      activeCount?: unknown;
    } | null;
  } | null;
}

function parseLivePushBanner(message: unknown): LivePushBannerState | null {
  if (!message || typeof message !== 'object') {
    return null;
  }
  const candidate = message as SwPushReceivedMessage;
  if (candidate.type !== PUSH_RECEIVED_MESSAGE_TYPE) {
    return null;
  }
  const payload = candidate.payload && typeof candidate.payload === 'object' ? candidate.payload : {};
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : '약이음 복약 알림';
  const body = typeof payload.body === 'string' ? payload.body.trim() : '';
  const nestedData = payload.data && typeof payload.data === 'object' ? payload.data : null;
  const targetPath = buildNotificationTargetPath({
    url: typeof payload.url === 'string' ? payload.url : null,
    notificationType: nestedData?.type ?? null,
    profileId: nestedData?.profileId ?? null,
    payload: nestedData,
  });
  const osNotification =
    candidate.meta && typeof candidate.meta === 'object' ? candidate.meta.osNotification : null;
  const osNotificationWarning =
    osNotification && typeof osNotification === 'object' && osNotification.ok === false
      ? OS_NOTIFICATION_BLOCKED_WARNING
      : null;

  return { title, body, targetPath, osNotificationWarning };
}

function subscribeNetworkOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

function getNetworkOnlineSnapshot(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

const NAV_ITEMS = [
  { to: '/', label: '오늘 복약', Icon: CheckCircle2, end: true },
  { to: '/medications', label: '복용 약물', Icon: Pill, end: false },
  { to: '/calendar', label: '캘린더', Icon: CalendarDays, end: false },
  { to: '/settings', label: '설정', Icon: Settings, end: false },
];

const DESKTOP_QUICK_LINKS = [
  { to: '/profiles', label: '프로필 관리', Icon: Users },
  { to: '/report', label: '복약 리포트', Icon: FileText },
];

function NotificationBellControl({ enabled }: { enabled: boolean }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread-summary'],
    queryFn: () => notificationService.getNotifications({ unreadOnly: true, page: 0, size: 1 }),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const serverUnreadCount = unreadQuery.data?.unreadCount;
  const unreadCount = serverUnreadCount ?? 0;
  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  useEffect(() => {
    if (!enabled || typeof serverUnreadCount !== 'number') {
      return;
    }
    void syncAppBadge(serverUnreadCount);
  }, [enabled, serverUnreadCount]);

  return (
    <>
      <button
        type="button"
        aria-controls={NOTIFICATION_DRAWER_ID}
        aria-expanded={drawerOpen}
        aria-label={
          unreadCount > 0 ? `알림 이력함 열기 (미읽음 ${badgeLabel}건)` : '알림 이력함 열기'
        }
        onClick={() => setDrawerOpen((prev) => !prev)}
        className="relative inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-subtle bg-surface text-icon transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-missed-fg px-1 text-[11px] leading-none font-bold text-surface tabular-nums"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      <NotificationDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />
    </>
  );
}

/**
 * 데스크톱(>= lg) 좌측 고정 사이드바 + 와이드 워크스페이스(max-w-[1440px]) 및
 * 모바일·태블릿(< lg) 상단 컴팩트 헤더 + 하단 4탭 바 분리형 공통 셸.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useContext(QueryClientContext);
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const location = useLocation();
  useOfflineIntakeAutoSync(resolveQueueUserScope(auth), queryClient);

  const handleNavTransitionClick = (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      location.pathname === to
    ) {
      return;
    }
    event.preventDefault();
    void runViewTransition(
      () => {
        void navigate(to);
      },
      { focusSelector: '#main-content h1, #main-content' },
    );
  };
  const isOnline = useSyncExternalStore(subscribeNetworkOnline, getNetworkOnlineSnapshot);
  const isFallbackActive = useSyncExternalStore(
    subscribeSnapshotFallback,
    isSnapshotFallbackActive,
  );
  const showOfflineBanner = !isOnline || isFallbackActive;
  const pwaUpdate = pwa.usePwaUpdate();
  const [livePushBanner, setLivePushBanner] = useState<LivePushBannerState | null>(null);

  useEffect(() => {
    const handleOnlineRecovery = () => {
      resetSnapshotFallbackFlags();
      void queryClient?.invalidateQueries();
    };
    window.addEventListener('online', handleOnlineRecovery);
    return () => {
      window.removeEventListener('online', handleOnlineRecovery);
    };
  }, [queryClient]);

  const isLoggedIn = Boolean(auth?.user);
  const userPushEnabled = auth?.user?.pushEnabled;

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !navigator.serviceWorker ||
      typeof navigator.serviceWorker.addEventListener !== 'function'
    ) {
      return;
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (
        event.data &&
        typeof event.data === 'object' &&
        (event.data as { type?: unknown }).type === PUSH_SUBSCRIPTION_CHANGED_MESSAGE_TYPE
      ) {
        if (isLoggedIn && userPushEnabled !== false) {
          void pushNotifications.syncExistingPushSubscription({
            pushEnabled: userPushEnabled,
          });
        }
        return;
      }

      const nextBanner = parseLivePushBanner(event.data);
      if (!nextBanner) {
        return;
      }
      setLivePushBanner(nextBanner);
      void queryClient?.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient?.invalidateQueries({ queryKey: ['dashboard', 'today'] });
    };

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
    };
  }, [isLoggedIn, queryClient, userPushEnabled]);

  return (
    <div className="min-h-dvh bg-canvas text-foreground lg:flex">
      <a
        href="#main-content"
        className="sr-only print:hidden focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        본문으로 건너뛰기
      </a>

      {/* 데스크톱(>= lg) 좌측 고정 내비게이션 사이드바 */}
      <aside
        data-testid="desktop-sidebar"
        aria-label="사이드바 내비게이션"
        className="hidden lg:sticky lg:top-0 lg:z-30 lg:flex lg:h-dvh lg:w-[min(16rem,24vw)] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-border-subtle lg:bg-surface xl:w-[min(17.5rem,22vw)] print:hidden"
      >
        <div className="flex flex-col gap-6 overflow-y-auto px-4 py-5 xl:px-5">
          <div className="flex items-center gap-2.5 px-2">
            <NavLink
              to="/"
              end
              onClick={(event) => handleNavTransitionClick(event, '/')}
              className="flex min-h-11 items-center gap-2.5 rounded-xl px-1 text-2xl font-extrabold tracking-tight text-primary transition-transform active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-icon-on-sage">
                <Pill className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>약이음</span>
            </NavLink>
          </div>

          <nav aria-label="주 메뉴" className="flex flex-col gap-1.5">
            {NAV_ITEMS.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={(event) => handleNavTransitionClick(event, to)}
                className={({ isActive }) =>
                  cn(
                    'group flex min-h-12 items-center gap-3 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-base font-semibold transition-[color,background-color,transform] active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    isActive
                      ? 'bg-sage text-sage-foreground shadow-2xs'
                      : 'text-muted-foreground hover:bg-subtle hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-5 w-5 shrink-0 transition-colors',
                        isActive ? 'text-icon-on-sage' : 'text-icon-muted group-hover:text-icon',
                      )}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="space-y-1.5 border-t border-border-subtle pt-5">
            <p className="px-3.5 text-xs font-semibold text-caption">빠른 바로가기</p>
            {DESKTOP_QUICK_LINKS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={(event) => handleNavTransitionClick(event, to)}
                className={({ isActive }) =>
                  cn(
                    'group flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    isActive
                      ? 'bg-subtle text-primary'
                      : 'text-muted-foreground hover:bg-subtle hover:text-foreground',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0 text-icon-muted group-hover:text-icon" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </div>

        <div className="space-y-3 border-t border-border-subtle px-5 py-4 text-xs text-muted-foreground">
          {auth?.user?.name && (
            <p className="truncate font-semibold text-foreground">{auth.user.name}님</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to="/terms"
              className="hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              이용약관
            </Link>
            <Link
              to="/privacy"
              className="hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              개인정보처리방침
            </Link>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-header-padding sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm print:hidden">
          <div
            data-testid="app-header-inner"
            className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 lg:px-8 xl:px-10"
          >
            <div className="flex shrink-0 items-center gap-2">
              <NavLink
                to="/"
                end
                aria-label="약이음 홈"
                onClick={(event) => handleNavTransitionClick(event, '/')}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-1 text-xl font-bold tracking-tight text-primary transition-transform active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:justify-start lg:hidden"
              >
                <Pill className="h-6 w-6 shrink-0 text-icon-brand" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">약이음</span>
              </NavLink>
              <span className="hidden text-sm font-medium text-muted-foreground lg:inline">
                복약 관리 워크스페이스
              </span>
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2.5 lg:flex-initial">
              <ProfileSwitcher />
              {queryClient && <NotificationBellControl enabled={Boolean(auth?.user ?? true)} />}
              <ThemeToggle mode="two-state" className="md:hidden" />
              <ThemeToggle compact className="hidden md:inline-flex" />
            </div>
          </div>

          <div role="status" aria-live="polite" aria-atomic="true">
            {livePushBanner && (
              <div
                data-testid="live-push-banner"
                className="yakieum-enter border-t border-sage-border bg-sage text-sage-foreground"
              >
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 lg:px-8 xl:px-10">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <Bell className="mt-0.5 h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold break-words">{livePushBanner.title}</p>
                      {livePushBanner.body && (
                        <p className="text-xs leading-snug break-words sm:text-sm">
                          {livePushBanner.body}
                        </p>
                      )}
                      {livePushBanner.osNotificationWarning && (
                        <p
                          data-testid="live-push-os-warning"
                          className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-warning-border/50 bg-warning-bg px-2.5 py-1.5 text-xs font-semibold text-warning-fg break-words"
                        >
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            {livePushBanner.osNotificationWarning}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const target = livePushBanner.targetPath;
                        setLivePushBanner(null);
                        void navigate(target);
                      }}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border border-sage-border bg-surface px-3 text-xs font-semibold text-primary transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span>바로 보기</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="실시간 알림 배너 닫기"
                      onClick={() => setLivePushBanner(null)}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl text-sage-foreground transition-colors hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div role="status" aria-live="polite" aria-atomic="true">
            {pwaUpdate.updateAvailable && !pwaUpdate.dismissed && (
              <div
                data-testid="app-update-banner"
                className="yakieum-enter border-t border-info-border/40 bg-info-bg text-info-fg"
              >
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 lg:px-8 xl:px-10">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <RefreshCw className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold break-words">
                        새 버전의 약이음이 준비되었습니다.
                      </p>
                      <p className="text-xs leading-snug break-words">
                        업데이트를 누르면 앱을 재설치하지 않고 최신 기능을 바로 사용할 수 있습니다.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pwaUpdate.isApplying}
                      aria-busy={pwaUpdate.isApplying}
                      onClick={() => void pwa.applyAppUpdate()}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-info-border/50 bg-surface px-3 text-xs font-semibold text-primary transition-colors hover:bg-subtle disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <RefreshCw
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          pwaUpdate.isApplying && 'motion-safe:animate-spin',
                        )}
                        aria-hidden="true"
                      />
                      <span>{pwaUpdate.isApplying ? '업데이트 적용 중...' : '지금 업데이트'}</span>
                    </button>
                    <button
                      type="button"
                      aria-label="업데이트 안내 닫기"
                      disabled={pwaUpdate.isApplying}
                      onClick={pwaUpdate.dismissUpdateBanner}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl text-info-fg transition-colors hover:bg-surface/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {showOfflineBanner && (
            <div
              role="status"
              aria-live="polite"
              className="border-t border-warning-border/40 bg-warning-bg text-warning-fg"
            >
              <div className="mx-auto flex max-w-[1440px] items-center gap-2 px-4 py-2 text-xs font-medium sm:px-6 sm:text-sm lg:px-8 xl:px-10">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{OFFLINE_BANNER_MESSAGE}</span>
              </div>
            </div>
          )}
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="@container/main safe-main-padding mx-auto w-full max-w-[1440px] flex-1 pt-6 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:pt-8"
        >
          {children}
        </main>
      </div>

      {/* 모바일·태블릿(< lg) 하단 4탭 내비게이션 바 */}
      <nav
        aria-label="모바일 하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface/95 backdrop-blur-sm lg:hidden print:hidden"
        style={{
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        }}
      >
        <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1 pt-1.5">
          {NAV_ITEMS.map(({ to, label, Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={(event) => handleNavTransitionClick(event, to)}
                className={({ isActive }) =>
                  cn(
                    'group flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    isActive
                      ? 'bg-sage text-sage-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-5 w-5 transition-colors',
                        isActive ? 'text-icon-on-sage' : 'text-icon-muted group-hover:text-icon',
                      )}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
