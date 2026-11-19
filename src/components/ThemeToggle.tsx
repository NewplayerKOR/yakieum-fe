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

/** 시스템/라이트/다크 3상태 테마 전환 토글 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="화면 테마 선택"
      className="inline-flex items-center gap-1 rounded-xl border border-border-subtle bg-subtle p-1"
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
