import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: 'system', label: '시스템', Icon: Monitor },
  { value: 'light', label: '라이트', Icon: Sun },
  { value: 'dark', label: '다크', Icon: Moon },
];

interface ThemeToggleProps {
  compact?: boolean;
  /** 'three-state': 시스템/라이트/다크 3버튼, 'two-state': 모바일 헤더용 단일 반대 테마 토글 */
  mode?: 'three-state' | 'two-state';
  className?: string;
}

/** 시스템/라이트/다크 3상태 또는 모바일 2-state 컴팩트 테마 전환 토글 */
export function ThemeToggle({
  compact = false,
  mode = 'three-state',
  className,
}: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();

  if (mode === 'two-state') {
    const isDark = resolvedTheme === 'dark';
    const ToggleIcon = isDark ? Sun : Moon;
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? '라이트 테마로 전환' : '다크 테마로 전환'}
        className={cn(
          'inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-subtle bg-surface text-icon transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          className,
        )}
      >
        <ToggleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="화면 테마 선택"
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border border-border-subtle bg-subtle p-1',
        className,
      )}
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const active = theme === value;
        const accessibleLabel =
          value === 'system'
            ? `시스템 설정 따름 (현재 ${resolvedTheme === 'dark' ? '다크' : '라이트'})`
            : `${label} 테마`;

        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={active}
            aria-label={accessibleLabel}
            className={cn(
              'group inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              active
                ? 'bg-surface text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                active ? 'text-icon-brand' : 'text-icon-muted group-hover:text-icon',
              )}
              aria-hidden="true"
            />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
