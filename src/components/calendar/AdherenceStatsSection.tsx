import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import * as statisticsService from '@/services/statistics.service';
import { addDaysToDateKey, getMonthDateRange } from '@/services/statistics.service';
import { getErrorMessage } from '@/types/error-codes';

interface AdherenceStatsSectionProps {
  profileId: number;
  calendarYear: number;
  calendarMonth: number;
  todayKey: string;
}

type PeriodPreset = 'month' | '7d' | '30d' | 'custom';

function getAdherenceBarColor(rate: number): string {
  if (rate >= 80) {
    return 'bg-taken-fg';
  }
  if (rate >= 50) {
    return 'bg-pending-fg';
  }
  return 'bg-missed-fg';
}

export function AdherenceStatsSection({
  profileId,
  calendarYear,
  calendarMonth,
  todayKey,
}: AdherenceStatsSectionProps) {
  const userId = useOptionalAuth()?.user?.userId ?? null;
  const initialRange = getMonthDateRange(calendarYear, calendarMonth);
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [customStartDate, setCustomStartDate] = useState(initialRange.startDate);
  const [customEndDate, setCustomEndDate] = useState(initialRange.endDate);

  const monthRange = getMonthDateRange(calendarYear, calendarMonth);

  const resolvedRange = (() => {
    if (preset === 'month') {
      return monthRange;
    }
    if (preset === '7d') {
      return {
        startDate: addDaysToDateKey(todayKey, -6),
        endDate: todayKey,
      };
    }
    if (preset === '30d') {
      return {
        startDate: addDaysToDateKey(todayKey, -29),
        endDate: todayKey,
      };
    }
    return {
      startDate: customStartDate,
      endDate: customEndDate,
    };
  })();

  const isRangeValid =
    Boolean(resolvedRange.startDate) &&
    Boolean(resolvedRange.endDate) &&
    resolvedRange.startDate <= resolvedRange.endDate;

  const statsQuery = useQuery({
    queryKey: [
      'statistics',
      profileId,
      'adherence',
      resolvedRange.startDate,
      resolvedRange.endDate,
    ],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: {
          userId,
          profileId,
          resource: 'adherence',
          variant: `${resolvedRange.startDate}:${resolvedRange.endDate}`,
        },
        fetcher: () =>
          statisticsService.getAdherenceStatistics(
            profileId,
            resolvedRange.startDate,
            resolvedRange.endDate,
          ),
      }),
    enabled: isRangeValid,
  });

  const handleSelectPreset = (nextPreset: Exclude<PeriodPreset, 'custom'>) => {
    setPreset(nextPreset);
    if (nextPreset === 'month') {
      setCustomStartDate(monthRange.startDate);
      setCustomEndDate(monthRange.endDate);
    } else if (nextPreset === '7d') {
      setCustomStartDate(addDaysToDateKey(todayKey, -6));
      setCustomEndDate(todayKey);
    } else {
      setCustomStartDate(addDaysToDateKey(todayKey, -29));
      setCustomEndDate(todayKey);
    }
  };

  const stats = statsQuery.data;
  const clampedOverall = Math.min(100, Math.max(0, stats?.overallAdherenceRate ?? 0));

  return (
    <section className="space-y-4" aria-label="복약 순응도 통계 리포트">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <CardTitle>기간별 복약 순응도 리포트</CardTitle>
              </div>
              <CardDescription>
                선택 기간({resolvedRange.startDate} ~ {resolvedRange.endDate})의 전체 및 약물별
                복약 달성률을 확인합니다.
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={preset === 'month' ? 'default' : 'outline'}
                onClick={() => handleSelectPreset('month')}
              >
                선택 월
              </Button>
              <Button
                type="button"
                size="sm"
                variant={preset === '7d' ? 'default' : 'outline'}
                onClick={() => handleSelectPreset('7d')}
              >
                최근 7일
              </Button>
              <Button
                type="button"
                size="sm"
                variant={preset === '30d' ? 'default' : 'outline'}
                onClick={() => handleSelectPreset('30d')}
              >
                최근 30일
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="stats-start-date">시작일</Label>
              <DatePicker
                id="stats-start-date"
                value={resolvedRange.startDate}
                presets={[{ label: '오늘', value: todayKey }]}
                onChange={(nextStart) => {
                  if (!nextStart) {
                    return;
                  }
                  setPreset('custom');
                  setCustomStartDate(nextStart);
                  setCustomEndDate(resolvedRange.endDate);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="stats-end-date">종료일</Label>
              <DatePicker
                id="stats-end-date"
                value={resolvedRange.endDate}
                presets={[{ label: '오늘', value: todayKey }]}
                onChange={(nextEnd) => {
                  if (!nextEnd) {
                    return;
                  }
                  setPreset('custom');
                  setCustomStartDate(resolvedRange.startDate);
                  setCustomEndDate(nextEnd);
                }}
              />
            </div>
          </div>

          {!isRangeValid ? (
            <p role="alert" className="text-sm font-medium text-missed-fg">
              종료일은 시작일보다 같거나 이후여야 합니다.
            </p>
          ) : statsQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              순응도 통계를 계산하는 중입니다...
            </p>
          ) : statsQuery.isError ? (
            <p role="alert" className="py-6 text-center text-sm font-medium text-missed-fg">
              {getErrorMessage(statsQuery.error, '순응도 통계를 불러오지 못했습니다.')}
            </p>
          ) : stats ? (
            <>
              <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-muted-foreground">
                    전체 복약 순응도
                  </span>
                  <span className="text-3xl font-extrabold tabular-nums text-primary">
                    {stats.overallAdherenceRate.toFixed(1)}%
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="전체 복약 순응도"
                  aria-valuenow={Math.round(clampedOverall)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3 w-full overflow-hidden rounded-full bg-surface"
                >
                  <div
                    className={`h-full rounded-full transition-all ${getAdherenceBarColor(clampedOverall)}`}
                    style={{ width: `${clampedOverall}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
                  <div className="rounded-xl bg-surface px-3 py-2.5">
                    <span className="block text-xs text-caption">총 예정</span>
                    <span className="text-lg font-bold tabular-nums text-foreground">
                      {stats.totalScheduledCount}건
                    </span>
                  </div>
                  <div className="rounded-xl bg-taken-bg px-3 py-2.5">
                    <span className="block text-xs text-taken-fg">복용 완료</span>
                    <span className="text-lg font-bold tabular-nums text-taken-fg">
                      {stats.takenCount}건
                    </span>
                  </div>
                  <div className="rounded-xl bg-missed-bg px-3 py-2.5">
                    <span className="block text-xs text-missed-fg">미복용</span>
                    <span className="text-lg font-bold tabular-nums text-missed-fg">
                      {stats.missedCount}건
                    </span>
                  </div>
                  <div className="rounded-xl bg-skipped-bg px-3 py-2.5">
                    <span className="block text-xs text-skipped-fg">건너뜀</span>
                    <span className="text-lg font-bold tabular-nums text-skipped-fg">
                      {stats.skippedCount}건
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-base font-bold text-foreground">약물별 복약 순응도</h3>
                {stats.byMedication.length === 0 ? (
                  <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-5 text-center text-sm text-muted-foreground">
                    선택한 기간에 집계된 약물별 복약 기록이 없습니다.
                  </p>
                ) : (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby="adherence-table-caption"
                    className="responsive-table-wrapper rounded-xl border border-border-subtle bg-surface"
                  >
                    <table
                      className="responsive-adherence-table text-sm"
                      style={
                        {
                          '--label-2': '"복용 / 예정"',
                          '--label-3': '"미복용"',
                          '--label-4': '"순응도"',
                        } as CSSProperties
                      }
                    >
                      <caption id="adherence-table-caption" className="sr-only">
                        약물별 복약 순응도 상세
                      </caption>
                      <thead>
                        <tr className="border-b border-border-subtle text-left text-xs font-semibold text-muted-foreground">
                          <th scope="col" className="px-4 py-3">
                            약물명
                          </th>
                          <th scope="col" className="px-4 py-3 text-right">
                            복용 / 예정
                          </th>
                          <th scope="col" className="px-4 py-3 text-right">
                            미복용
                          </th>
                          <th scope="col" className="px-4 py-3 text-right">
                            순응도
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.byMedication.map((med) => {
                          const rate = Math.min(100, Math.max(0, med.adherenceRate));
                          return (
                            <tr
                              key={med.medicationId}
                              className="border-b border-border-subtle last:border-b-0"
                            >
                              <th
                                scope="row"
                                className="px-4 py-3 text-left font-bold text-foreground"
                              >
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span className="min-w-0 break-words">{med.displayName}</span>
                                  {med.groupName && <Badge variant="default">{med.groupName}</Badge>}
                                </div>
                              </th>
                              <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                                {med.takenCount} / {med.totalCount}회
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-missed-fg">
                                {med.missedCount}회
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-end gap-2">
                                  <div
                                    aria-hidden="true"
                                    className="h-2.5 w-20 shrink-0 overflow-hidden rounded-full bg-subtle sm:w-24"
                                  >
                                    <div
                                      className={`h-full rounded-full ${getAdherenceBarColor(rate)}`}
                                      style={{ width: `${rate}%` }}
                                    />
                                  </div>
                                  <span className="min-w-12 text-right font-bold tabular-nums text-foreground">
                                    {med.adherenceRate.toFixed(1)}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
