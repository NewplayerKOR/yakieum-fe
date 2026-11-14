import { CalendarDays, CheckCircle2, Pill, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ProfileSwitcher } from '@/components/layout/ProfileSwitcher';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: '오늘 복약', Icon: CheckCircle2, end: true },
  { to: '/medications', label: '복용 약물', Icon: Pill, end: false },
  { to: '/calendar', label: '캘린더', Icon: CalendarDays, end: false },
  { to: '/settings', label: '설정', Icon: Settings, end: false },
];

/**
 * 데스크톱 집중형(max-w-4xl) 상단 내비게이션 + 프로필 스위처 + 모바일 하단 탭 바 공통 셸
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-foreground">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 max-w-4xl items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-4">
            <NavLink
              to="/"
              className="flex min-h-11 shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-primary"
            >
              <Pill className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">필로그</span>
            </NavLink>

            <nav aria-label="주 메뉴" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map(({ to, label, Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-sage text-sage-foreground'
                        : 'text-muted-foreground hover:bg-subtle hover:text-foreground',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
            <ProfileSwitcher />
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 pt-6 pb-28 sm:px-6 md:pt-8 md:pb-12">
        {children}
      </main>

      <nav
        aria-label="모바일 하단 메뉴"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface/95 backdrop-blur-sm md:hidden"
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
                    'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold transition-colors',
                    isActive
                      ? 'bg-sage text-sage-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
