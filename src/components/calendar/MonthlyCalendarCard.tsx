import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  DAILY_BADGE_META,
  formatDateKey,
  getMonthDaysCount,
  getMonthFirstWeekday,
  type CalendarDaySummary,
} from '@/services/statistics.service';
import { DailyCalendarBadge } from '@/types/enums';

interface MonthlyCalendarCardProps {
  year: number;
  month: number;
  todayKey: string;
  selectedDate: string;
  days: CalendarDaySummary[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function MonthlyCalendarCard({
  year,
  month,
  todayKey,
  selectedDate,
  days,
  isLoading,
  isError,
  errorMessage,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onSelectDate,
}: MonthlyCalendarCardProps) {
  const daysByDate = useMemo(() => {
    const map = new Map<string, CalendarDaySummary>();
    for (const item of days) {
      map.set(item.date, item);
    }
    return map;
  }, [days]);

  const firstWeekday = getMonthFirstWeekday(year, month);
  const daysInMonth = getMonthDaysCount(year, month);

  const calendarCells = useMemo(() => {
    const cells: Array<{
      key: string;
      dayNumber: number | null;
      dateKey: string | null;
      summary: CalendarDaySummary | null;
    }> = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({
        key: `empty-start-${i}`,
        dayNumber: null,
        dateKey: null,
        summary: null,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = formatDateKey(year, month, day);
      cells.push({
        key: dateKey,
        dayNumber: day,
        dateKey,
        summary: daysByDate.get(dateKey) ?? null,
      });
    }

    return cells;
  }, [daysByDate, daysInMonth, firstWeekday, month, year]);

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              {year}년 {month}월 복약 캘린더
            </CardTitle>
            <CardDescription>
              날짜를 선택하면 해당 일자의 복약 체크 상세 내역을 확인할 수 있습니다.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="이전 달"
              onClick={onPrevMonth}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onJumpToday}>
              오늘
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="다음 달"
              onClick={onNextMonth}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-2 sm:px-6">
        {isError ? (
          <p role="alert" className="py-6 text-center text-sm font-medium text-missed-fg">
            {errorMessage || '월간 복약 캘린더를 불러오지 못했습니다.'}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-0.5 text-center sm:gap-1.5" role="presentation">
              {WEEKDAYS.map((weekday, idx) => (
                <div
                  key={weekday}
                  className={cn(
                    'min-w-0 py-1.5 text-xs font-semibold',
                    idx === 0
                      ? 'text-missed-fg'
                      : idx === 6
                        ? 'text-primary'
                        : 'text-muted-foreground',
                  )}
                >
                  {weekday}
                </div>
              ))}
            </div>

            {isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                월간 복약 현황을 불러오는 중입니다...
              </p>
            ) : (
              <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5" role="group" aria-label="월간 복약 날짜 목록">
                {calendarCells.map((cell) => {
                  if (!cell.dayNumber || !cell.dateKey) {
                    return <div key={cell.key} aria-hidden="true" className="min-h-14 min-w-0 sm:min-h-16" />;
                  }

                  const badge = cell.summary?.dailyBadge ?? DailyCalendarBadge.NONE;
                  const meta = DAILY_BADGE_META[badge];
                  const isSelected = cell.dateKey === selectedDate;
                  const isToday = cell.dateKey === todayKey;
                  const summaryLabel =
                    cell.summary && cell.summary.totalCount > 0
                      ? `${meta.label}, ${cell.summary.takenCount}/${cell.summary.totalCount}건`
                      : meta.label;

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={`${year}년 ${month}월 ${cell.dayNumber}일${isToday ? ', 오늘' : ''}, ${summaryLabel}`}
                      data-calendar-today={isToday ? 'true' : undefined}
                      onClick={() => onSelectDate(cell.dateKey!)}
                      className={cn(
                        'flex min-h-14 min-w-0 flex-col items-center justify-between rounded-xl border px-0.5 py-1.5 text-left transition-[color,background-color,border-color,transform] cursor-pointer active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:min-h-16 sm:p-2',
                        meta.surfaceClass,
                        isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-surface',
                        isToday && !isSelected && 'border-primary',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums sm:text-sm',
                          isToday && 'bg-primary text-primary-foreground',
                        )}
                      >
                        {cell.dayNumber}
                      </span>

                      <span className="flex items-center gap-1 text-[11px] font-semibold leading-none">
                        <span
                          aria-hidden="true"
                          data-calendar-dot="true"
                          className={cn('inline-block h-2 w-2 rounded-full', meta.dotClass)}
                        />
                        <span aria-hidden="true" className="leading-none sm:hidden">
                          {meta.symbol}
                        </span>
                        <span className="hidden sm:inline">{meta.shortLabel}</span>
                      </span>

                      {cell.summary && cell.summary.totalCount > 0 ? (
                        <span className="text-[10px] font-medium tabular-nums opacity-90">
                          {cell.summary.takenCount}/{cell.summary.totalCount}
                        </span>
                      ) : (
                        <span className="text-[10px] opacity-60" aria-hidden="true">
                          –
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
              {(
                [
                  DailyCalendarBadge.ALL_TAKEN,
                  DailyCalendarBadge.PARTIAL,
                  DailyCalendarBadge.HAS_MISSED,
                  DailyCalendarBadge.NONE,
                ] as const
              ).map((badgeKey) => {
                const meta = DAILY_BADGE_META[badgeKey];
                return (
                  <span key={badgeKey} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      data-calendar-dot="true"
                      className={cn('inline-block h-2.5 w-2.5 rounded-full', meta.dotClass)}
                    />
                    <span>
                      {meta.label} ({meta.symbol})
                    </span>
                  </span>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
