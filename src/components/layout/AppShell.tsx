import { QueryClientContext, useQuery } from '@tanstack/react-query';
import { Bell, CalendarDays, CheckCircle2, Pill, Settings, WifiOff } from 'lucide-react';
import { useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  NOTIFICATION_DRAWER_ID,
  NotificationDrawer,
} from '@/components/layout/NotificationDrawer';
import { ProfileSwitcher } from '@/components/layout/ProfileSwitcher';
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
import { cn } from '@/lib/utils';
import * as notificationService from '@/services/notification.service';

const OFFLINE_BANNER_MESSAGE =
  '오프라인/서버 연결 대기 모드 — 마지막 동기화 기준 복약 일정을 표시합니다';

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

function NotificationBellControl({ enabled }: { enabled: boolean }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread-summary'],
    queryFn: () => notificationService.getNotifications({ unreadOnly: true, page: 0, size: 1 }),
    enabled,
    staleTime: 30_000,
  });

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;
  const badgeLabel = unreadCount > 99 ? '99+' : String(unreadCount);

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
 * 데스크톱 집중형(max-w-4xl) 상단 내비게이션 + 프로필 스위처 + 알림 이력함 + 연결 상태 배너 + 모바일 하단 탭 바 공통 셸
 */
export function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useContext(QueryClientContext);
  const auth = useOptionalAuth();
  useOfflineIntakeAutoSync(resolveQueueUserScope(auth), queryClient);
  const isOnline = useSyncExternalStore(subscribeNetworkOnline, getNetworkOnlineSnapshot);
  const isFallbackActive = useSyncExternalStore(
    subscribeSnapshotFallback,
    isSnapshotFallbackActive,
  );
  const showOfflineBanner = !isOnline || isFallbackActive;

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

  return (
    <div className="min-h-dvh bg-canvas text-foreground">
      <a
        href="#main-content"
        className="sr-only print:hidden focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        본문으로 건너뛰기
      </a>

      <header className="safe-header-padding sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm print:hidden">
        <div
          data-testid="app-header-inner"
          className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 xl:gap-3"
        >
          <div className="flex shrink-0 items-center gap-2 lg:gap-4">
            <NavLink
              to="/"
              end
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-1 text-xl font-bold tracking-tight text-primary transition-transform active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:justify-start"
            >
              <Pill className="h-6 w-6 shrink-0 text-icon-brand" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">약이음</span>
            </NavLink>

            <nav aria-label="주 메뉴" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map(({ to, label, Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'group inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-sm font-semibold transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:px-3',
                      isActive
                        ? 'bg-sage text-sage-foreground'
                        : 'text-muted-foreground hover:bg-subtle hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-colors',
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
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2 md:flex-initial">
            <ProfileSwitcher />
            {queryClient && <NotificationBellControl enabled={Boolean(auth?.user ?? true)} />}
            <ThemeToggle mode="two-state" className="md:hidden" />
            <ThemeToggle compact className="hidden md:inline-flex" />
          </div>
        </div>
        {showOfflineBanner && (
          <div
            role="status"
            aria-live="polite"
            className="border-t border-warning-border/40 bg-warning-bg text-warning-fg"
          >
            <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-xs font-medium sm:px-6 sm:text-sm">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{OFFLINE_BANNER_MESSAGE}</span>
            </div>
          </div>
        )}
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="safe-main-padding mx-auto w-full max-w-4xl pt-6 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:pt-8"
      >
        {children}
      </main>

      <nav
        aria-label="모바일 하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface/95 backdrop-blur-sm md:hidden print:hidden"
        style={{
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(0.5rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.5rem, env(safe-area-inset-right, 0px))',
        }}
      >
        <ul className="mx-auto grid max-w-md grid-cols-4 gap-1 pt-1.5">
          {NAV_ITEMS.map(({ to, label, Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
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
