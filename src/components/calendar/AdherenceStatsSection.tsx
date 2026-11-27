import { useQuery } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, Flame, Lightbulb, Trophy } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { AdherenceStatsSkeleton } from '@/components/ui/skeleton';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import { keepSameProfilePreviousData } from '@/lib/optimistic-cache';
import { TIME_SLOT_LABELS } from '@/services/schedule.service';
import * as statisticsService from '@/services/statistics.service';
import {
  addDaysToDateKey,
  getMonthDateRange,
  type AdherenceInsightsResponse,
  type AdherenceStatisticsResponse,
} from '@/services/statistics.service';
import { getErrorMessage } from '@/types/error-codes';

interface AdherenceStatsSectionProps {
  profileId: number;
  calendarYear: number;
  calendarMonth: number;
  todayKey: string;
}

type PeriodPreset = 'month' | '7d' | '30d' | 'custom';

function getAdherenceTier(rate: number): 'high' | 'medium' | 'low' {
  if (rate >= 80) {
    return 'high';
  }
  if (rate >= 50) {
    return 'medium';
  }
  return 'low';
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
    placeholderData: keepSameProfilePreviousData<AdherenceStatisticsResponse>(profileId),
  });

  const insightsQuery = useQuery({
    queryKey: [
      'statistics',
      profileId,
      'insights',
      resolvedRange.startDate,
      resolvedRange.endDate,
    ],
    queryFn: () =>
      statisticsService.getAdherenceInsights(
        profileId,
        resolvedRange.startDate,
        resolvedRange.endDate,
      ),
    enabled: isRangeValid,
    placeholderData: keepSameProfilePreviousData<AdherenceInsightsResponse>(profileId),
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
  const insights = insightsQuery.data;
  const weakestSlotStats = insights?.weakestTimeSlot
    ? insights.byTimeSlot.find((slot) => slot.timeSlot === insights.weakestTimeSlot) ?? null
    : null;
  const hasActualWeakestSlot = Boolean(
    insights?.weakestTimeSlot &&
      (weakestSlotStats
        ? weakestSlotStats.missedCount > 0 || weakestSlotStats.missRate > 0
        : (stats?.missedCount ?? 0) > 0),
  );
  const isAllTimeSlotsPerfect = Boolean(
    insights &&
      insights.byTimeSlot.some((slot) => slot.totalCount > 0) &&
      insights.byTimeSlot.every((slot) => slot.missedCount === 0 && slot.missRate === 0),
  );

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
            <AdherenceStatsSkeleton label="순응도 통계를 계산하는 중입니다..." />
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

                <progress
                  aria-label="전체 복약 순응도"
                  aria-valuetext={`${clampedOverall.toFixed(1)}%`}
                  value={clampedOverall}
                  max={100}
                  data-adherence-tier={getAdherenceTier(clampedOverall)}
                  className="adherence-progress block h-3 w-full"
                />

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

              {insightsQuery.data && (
                <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-foreground">
                      복약 스트릭 · 시간대별 패턴 인사이트
                    </h3>
                    <span className="text-xs text-caption">
                      {insightsQuery.data.startDate} ~ {insightsQuery.data.endDate}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-icon-on-sage">
                        <Flame className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="block text-xs text-caption">현재 연속 달성일</span>
                        <span className="text-xl font-extrabold tabular-nums text-foreground">
                          {insightsQuery.data.currentStreakDays}일
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-taken-bg text-taken-fg">
                        <Trophy className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="block text-xs text-caption">최장 연속 달성일</span>
                        <span className="text-xl font-extrabold tabular-nums text-foreground">
                          {insightsQuery.data.longestStreakDays}일
                        </span>
                      </div>
                    </div>
                  </div>

                  {hasActualWeakestSlot && insightsQuery.data.weakestTimeSlot ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
                    >
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          취약 시간대:{' '}
                          {TIME_SLOT_LABELS[insightsQuery.data.weakestTimeSlot] ??
                            insightsQuery.data.weakestTimeSlot}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed">
                          이 시간대의 미복용 비율이 가장 높습니다. 프로필 생활 시간대 슬롯이나
                          스케줄 알림 시각을 15~30분 조정해 보세요.
                        </p>
                      </div>
                    </div>
                  ) : isAllTimeSlotsPerfect ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p className="min-w-0 flex-1">
                        모든 시간대에서 복약을 100% 달성하고 있습니다! 현재 복약 습관을 유지해 보세요.
                      </p>
                    </div>
                  ) : null}

                  {insightsQuery.data.byTimeSlot.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-foreground">시간대별 달성률 · 미복용률</h4>
                      <ul className="space-y-2">
                        {insightsQuery.data.byTimeSlot.map((slot) => {
                          const slotRate = Math.min(100, Math.max(0, slot.adherenceRate));
                          const isWeakest =
                            hasActualWeakestSlot &&
                            insightsQuery.data?.weakestTimeSlot === slot.timeSlot &&
                            (slot.missedCount > 0 || slot.missRate > 0);
                          return (
                            <li
                              key={slot.timeSlot}
                              className="rounded-xl border border-border-subtle bg-surface px-3.5 py-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-foreground">
                                    {TIME_SLOT_LABELS[slot.timeSlot] ?? slot.timeSlot}
                                  </span>
                                  {isWeakest && (
                                    <Badge variant="warning" className="px-2 py-0.5 text-xs">
                                      집중 관리 필요
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                                  <span className="font-bold text-foreground">
                                    달성률 {slot.adherenceRate.toFixed(1)}%
                                  </span>
                                  <span className="text-missed-fg">
                                    미복용률 {slot.missRate.toFixed(1)}% ({slot.missedCount}/
                                    {slot.totalCount}건)
                                  </span>
                                </div>
                              </div>
                              <progress
                                aria-label={`${TIME_SLOT_LABELS[slot.timeSlot] ?? slot.timeSlot} 복약 달성률`}
                                aria-valuetext={`${slot.adherenceRate.toFixed(1)}%`}
                                value={slotRate}
                                max={100}
                                data-track="subtle"
                                data-adherence-tier={getAdherenceTier(slotRate)}
                                className="adherence-progress mt-2 block h-2.5 w-full"
                              />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}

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
                                  <span className="min-w-0 max-w-full break-words">{med.displayName}</span>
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
                                  <progress
                                    aria-hidden="true"
                                    value={rate}
                                    max={100}
                                    data-track="subtle"
                                    data-adherence-tier={getAdherenceTier(rate)}
                                    className="adherence-progress block h-2.5 w-20 shrink-0 sm:w-24"
                                  />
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
