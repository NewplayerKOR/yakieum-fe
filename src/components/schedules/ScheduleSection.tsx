import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, ChevronDown, Clock, Edit3, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ScheduleFormModal } from '@/components/schedules/ScheduleFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import type { Medication } from '@/services/medication.service';
import { formatTimeForInput } from '@/services/profile.service';
import * as scheduleService from '@/services/schedule.service';
import {
  ALL_DAYS_OF_WEEK,
  DAY_OF_WEEK_LABELS,
  MEAL_TIMING_LABELS,
  SCHEDULE_TYPE_LABELS,
  TIME_SLOT_LABELS,
  type DayOfWeek,
  type IntakeSchedule,
} from '@/services/schedule.service';
import { MealTiming, ScheduleType, TimeSlot } from '@/types/enums';

type ScheduleViewMode = 'medication' | 'time';
type TimeBucketKey = TimeSlot | 'CUSTOM';

const ALL_GROUP_FILTER = '__ALL__';
const UNGROUPED_FILTER = '';

const TIME_BUCKET_ORDER: readonly { key: TimeBucketKey; label: string }[] = [
  { key: TimeSlot.MORNING, label: '아침' },
  { key: TimeSlot.LUNCH, label: '점심' },
  { key: TimeSlot.DINNER, label: '저녁' },
  { key: TimeSlot.BEDTIME, label: '취침 전' },
  { key: 'CUSTOM', label: '직접 설정 · 간격' },
];

const SHORT_MEAL_TIMING_LABELS: Record<MealTiming, string> = {
  [MealTiming.BEFORE_MEAL]: '식전 30분',
  [MealTiming.AFTER_MEAL]: '식후 30분',
  [MealTiming.WITH_MEAL]: '식사와 함께',
  [MealTiming.EMPTY_STOMACH]: '공복',
  [MealTiming.ANYTIME]: '식사 무관',
};

function formatDaysSummary(daysOfWeek: readonly DayOfWeek[]): string {
  if (daysOfWeek.length === ALL_DAYS_OF_WEEK.length) {
    return '매일';
  }
  return daysOfWeek.map((day) => DAY_OF_WEEK_LABELS[day]).join('·');
}

function formatScheduleChipLabel(schedule: IntakeSchedule): string {
  const timeText = formatTimeForInput(schedule.plannedTime);
  if (schedule.scheduleType === ScheduleType.TIME_SLOT && schedule.timeSlot) {
    const slotLabel = TIME_SLOT_LABELS[schedule.timeSlot];
    const mealLabel = schedule.mealTiming ? ` ${SHORT_MEAL_TIMING_LABELS[schedule.mealTiming]}` : '';
    return `${slotLabel}${mealLabel} (${timeText})`;
  }
  if (schedule.scheduleType === ScheduleType.INTERVAL_HOURS && schedule.intervalHours) {
    return `${schedule.intervalHours}시간 간격 (${timeText})`;
  }
  return `직접 설정 (${timeText})`;
}

interface MedicationScheduleGroup {
  medicationId: number;
  medicationDisplayName: string;
  medicationGroupName: string | null;
  schedules: IntakeSchedule[];
  alarmOnCount: number;
  daysSummary: string;
}

interface ScheduleSectionProps {
  profileId: number;
  medications: Medication[];
  canEdit: boolean;
  pendingScheduleMedicationId?: number | null;
  onPendingScheduleHandled?: () => void;
  onFeedback: (feedback: { type: 'success' | 'error'; text: string }) => void;
}

export function ScheduleSection({
  profileId,
  medications,
  canEdit,
  pendingScheduleMedicationId = null,
  onPendingScheduleHandled,
  onFeedback,
}: ScheduleSectionProps) {
  const userId = useOptionalAuth()?.user?.userId ?? null;
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<IntakeSchedule | null>(null);
  const [quickAddMedicationId, setQuickAddMedicationId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IntakeSchedule | null>(null);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>('medication');
  const [groupFilterState, setGroupFilterState] = useState<{
    profileId: number;
    group: string;
  } | null>(null);

  const selectedGroupFilter =
    groupFilterState && groupFilterState.profileId === profileId
      ? groupFilterState.group
      : ALL_GROUP_FILTER;
  const setSelectedGroupFilter = (nextGroup: string) => {
    setGroupFilterState({ profileId, group: nextGroup });
  };

  const isPendingScheduleTrigger = canEdit && pendingScheduleMedicationId != null;
  const isModalOpen = modalOpen || isPendingScheduleTrigger;
  const effectiveEditingSchedule = isPendingScheduleTrigger ? null : editingSchedule;
  const effectiveDefaultMedicationId = isPendingScheduleTrigger
    ? pendingScheduleMedicationId
    : quickAddMedicationId;

  const handleModalOpenChange = (nextOpen: boolean) => {
    setModalOpen(nextOpen);
    if (!nextOpen) {
      setQuickAddMedicationId(null);
      onPendingScheduleHandled?.();
    }
  };

  const schedulesQuery = useQuery({
    queryKey: ['schedules', profileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'schedules' },
        fetcher: () => scheduleService.getSchedules(profileId, { activeOnly: true }),
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (scheduleId: number) => {
      const offlineMessage = assertOnlineForUnsupportedAction('복약 스케줄 비활성화');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return scheduleService.deleteSchedule(profileId, scheduleId);
    },
    onMutate: async (scheduleId) => {
      const schedulesKey = ['schedules', profileId] as const;
      await queryClient.cancelQueries({ queryKey: schedulesKey });
      const previousSchedules = queryClient.getQueryData<IntakeSchedule[]>(schedulesKey);
      if (previousSchedules) {
        queryClient.setQueryData<IntakeSchedule[]>(
          schedulesKey,
          previousSchedules.filter((item) => item.scheduleId !== scheduleId),
        );
      }
      setDeleteTarget(null);
      return { schedulesKey, previousSchedules };
    },
    onSuccess: () => {
      onFeedback({ type: 'success', text: '복약 스케줄을 비활성화했습니다.' });
    },
    onError: (error, _scheduleId, context) => {
      if (context && context.previousSchedules !== undefined) {
        queryClient.setQueryData(context.schedulesKey, context.previousSchedules);
      }
      setDeleteTarget(null);
      onFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '복약 스케줄 비활성화',
          '스케줄 비활성화에 실패했습니다.',
        ),
      });
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
      ]);
    },
  });

  const schedules = useMemo(() => schedulesQuery.data ?? [], [schedulesQuery.data]);

  const availableGroups = useMemo(() => {
    const names = new Set<string>();
    let hasUngrouped = false;
    for (const item of schedules) {
      const trimmed = item.medicationGroupName?.trim();
      if (trimmed) {
        names.add(trimmed);
      } else {
        hasUngrouped = true;
      }
    }
    return {
      names: Array.from(names),
      hasUngrouped,
    };
  }, [schedules]);

  const effectiveGroupFilter =
    selectedGroupFilter === ALL_GROUP_FILTER ||
    (selectedGroupFilter === UNGROUPED_FILTER && availableGroups.hasUngrouped) ||
    availableGroups.names.includes(selectedGroupFilter)
      ? selectedGroupFilter
      : ALL_GROUP_FILTER;

  const filteredSchedules = useMemo(() => {
    if (effectiveGroupFilter === ALL_GROUP_FILTER) {
      return schedules;
    }
    if (effectiveGroupFilter === UNGROUPED_FILTER) {
      return schedules.filter((item) => !item.medicationGroupName?.trim());
    }
    return schedules.filter((item) => item.medicationGroupName?.trim() === effectiveGroupFilter);
  }, [effectiveGroupFilter, schedules]);

  const medicationGroups = useMemo<MedicationScheduleGroup[]>(() => {
    const map = new Map<number, IntakeSchedule[]>();
    for (const schedule of filteredSchedules) {
      const list = map.get(schedule.medicationId);
      if (list) {
        list.push(schedule);
      } else {
        map.set(schedule.medicationId, [schedule]);
      }
    }

    return Array.from(map.entries()).map(([medicationId, items]) => {
      const sortedItems = items.toSorted((a, b) => a.plannedTime.localeCompare(b.plannedTime));
      const first = sortedItems[0];
      const alarmOnCount = sortedItems.filter((item) => item.alarmEnabled).length;
      const daySummaries = Array.from(
        new Set(sortedItems.map((item) => formatDaysSummary(item.daysOfWeek))),
      );
      return {
        medicationId,
        medicationDisplayName: first.medicationDisplayName,
        medicationGroupName: first.medicationGroupName,
        schedules: sortedItems,
        alarmOnCount,
        daysSummary: daySummaries.length === 1 ? daySummaries[0] : '요일 상이',
      };
    });
  }, [filteredSchedules]);

  const timeBuckets = useMemo(() => {
    const map = new Map<TimeBucketKey, IntakeSchedule[]>();
    for (const bucket of TIME_BUCKET_ORDER) {
      map.set(bucket.key, []);
    }
    for (const schedule of filteredSchedules) {
      const key: TimeBucketKey =
        schedule.scheduleType === ScheduleType.TIME_SLOT && schedule.timeSlot
          ? schedule.timeSlot
          : 'CUSTOM';
      map.get(key)!.push(schedule);
    }
    return TIME_BUCKET_ORDER.map((bucket) => ({
      ...bucket,
      schedules: (map.get(bucket.key) ?? []).toSorted((a, b) =>
        a.plannedTime.localeCompare(b.plannedTime),
      ),
    })).filter((bucket) => bucket.schedules.length > 0);
  }, [filteredSchedules]);

  const openEditModal = (schedule: IntakeSchedule) => {
    onPendingScheduleHandled?.();
    setQuickAddMedicationId(null);
    setEditingSchedule(schedule);
    setModalOpen(true);
  };

  const openCreateModalForMedication = (medicationId: number | null) => {
    onPendingScheduleHandled?.();
    setEditingSchedule(null);
    setQuickAddMedicationId(medicationId);
    setModalOpen(true);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-foreground">복약 스케줄</h2>
          <p className="text-sm text-muted-foreground break-words">
            등록된 스케줄 변경 시 오늘의 복약 체크리스트가 즉시 동기화됩니다.
          </p>
        </div>
        {canEdit && medications.length > 0 && (
          <Button
            variant="secondary"
            onClick={() => openCreateModalForMedication(null)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            스케줄 추가
          </Button>
        )}
      </div>

      <OfflineNotice actionLabel="복약 스케줄 등록·수정·삭제" />

      {schedules.length > 0 && (
        <div className="space-y-3">
          <div
            role="tablist"
            aria-label="복약 스케줄 보기 방식"
            className="flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-border-subtle"
          >
            <button
              id="schedule-tab-medication"
              type="button"
              role="tab"
              aria-selected={viewMode === 'medication'}
              onClick={() => setViewMode('medication')}
              className={
                viewMode === 'medication'
                  ? 'schedule-view-tab min-h-11 shrink-0 cursor-pointer px-4 py-2 text-sm font-bold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                  : 'schedule-view-tab min-h-11 shrink-0 cursor-pointer px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
              }
            >
              약물별 보기 ({medicationGroups.length})
            </button>
            <button
              id="schedule-tab-time"
              type="button"
              role="tab"
              aria-selected={viewMode === 'time'}
              onClick={() => setViewMode('time')}
              className={
                viewMode === 'time'
                  ? 'schedule-view-tab min-h-11 shrink-0 cursor-pointer px-4 py-2 text-sm font-bold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                  : 'schedule-view-tab min-h-11 shrink-0 cursor-pointer px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
              }
            >
              시간대별 보기 ({filteredSchedules.length})
            </button>
          </div>

          {availableGroups.names.length > 0 &&
            availableGroups.names.length + (availableGroups.hasUngrouped ? 1 : 0) >= 2 && (
            <div
              role="group"
              aria-label="복약 스케줄 약물 그룹 필터"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                aria-pressed={effectiveGroupFilter === ALL_GROUP_FILTER}
                onClick={() => setSelectedGroupFilter(ALL_GROUP_FILTER)}
                className={
                  effectiveGroupFilter === ALL_GROUP_FILTER
                    ? 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-primary bg-sage px-3.5 py-1.5 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                    : 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                }
              >
                전체 그룹
              </button>
              {availableGroups.names.map((groupName) => {
                const active = effectiveGroupFilter === groupName;
                return (
                  <button
                    key={groupName}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedGroupFilter(groupName)}
                    className={
                      active
                        ? 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-primary bg-sage px-3.5 py-1.5 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                        : 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                    }
                  >
                    {groupName}
                  </button>
                );
              })}
              {availableGroups.hasUngrouped && (
                <button
                  type="button"
                  aria-pressed={effectiveGroupFilter === UNGROUPED_FILTER}
                  onClick={() => setSelectedGroupFilter(UNGROUPED_FILTER)}
                  className={
                    effectiveGroupFilter === UNGROUPED_FILTER
                      ? 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-primary bg-sage px-3.5 py-1.5 text-xs font-semibold text-sage-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                      : 'touch-target-expand min-h-10 [@media(pointer:coarse)]:min-h-11 cursor-pointer rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                  }
                >
                  미분류
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {schedulesQuery.isLoading ? (
        <CardListSkeleton label="스케줄 목록을 불러오는 중..." count={2} />
      ) : schedules.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>등록된 복약 스케줄이 없습니다</CardTitle>
            <CardDescription>
              {medications.length === 0
                ? '먼저 복용 약물을 등록한 뒤 복약 스케줄을 추가해 주세요.'
                : '생활 슬롯, 절대 시각 또는 시간 간격으로 복약 스케줄을 등록해 보세요.'}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : filteredSchedules.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            선택한 그룹에 등록된 복약 스케줄이 없습니다.
          </CardContent>
        </Card>
      ) : viewMode === 'medication' ? (
        <div
          role="tabpanel"
          aria-labelledby="schedule-tab-medication"
          className="space-y-3"
        >
          {medicationGroups.map((group) => {
            const totalCount = group.schedules.length;
            const alarmBadgeVariant =
              group.alarmOnCount === totalCount
                ? 'taken'
                : group.alarmOnCount === 0
                  ? 'skipped'
                  : 'pending';
            const alarmSummaryText =
              group.alarmOnCount === totalCount
                ? '알림 ON'
                : group.alarmOnCount === 0
                  ? '알림 OFF'
                  : `알림 ${group.alarmOnCount}/${totalCount}`;

            return (
              <details
                key={group.medicationId}
                data-medication-schedule-card={group.medicationId}
                className="schedule-accordion-item rounded-2xl border border-border-subtle bg-surface shadow-xs"
              >
                <summary className="flex cursor-pointer flex-col gap-2.5 px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <ChevronDown
                        className="schedule-accordion-chevron h-4 w-4 shrink-0 text-icon-muted"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words text-base font-bold text-foreground">
                        {group.medicationDisplayName}
                      </span>
                      {group.medicationGroupName && (
                        <Badge variant="default" className="whitespace-nowrap">
                          {group.medicationGroupName}
                        </Badge>
                      )}
                      <Badge variant="outline" className="whitespace-nowrap">
                        총 {totalCount}회
                      </Badge>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <span className="whitespace-nowrap rounded-lg bg-subtle px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        {group.daysSummary}
                      </span>
                      <Badge variant={alarmBadgeVariant} className="whitespace-nowrap">
                        {group.alarmOnCount > 0 ? (
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {alarmSummaryText}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pl-6">
                    {group.schedules.map((schedule) => (
                      <span
                        key={schedule.scheduleId}
                        className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-subtle px-2.5 py-1 text-xs font-medium text-foreground"
                      >
                        <Clock className="h-3 w-3 shrink-0 text-icon-brand" aria-hidden="true" />
                        {formatScheduleChipLabel(schedule)}
                      </span>
                    ))}
                  </div>
                </summary>

                <div className="space-y-2.5 border-t border-border-subtle px-5 py-4">
                  <ul className="space-y-2">
                    {group.schedules.map((schedule) => (
                      <li
                        key={schedule.scheduleId}
                        className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-subtle/60 px-3.5 py-3 @[34rem]:flex-row @[34rem]:items-center @[34rem]:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge>{SCHEDULE_TYPE_LABELS[schedule.scheduleType]}</Badge>
                            <Badge variant="outline">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {formatTimeForInput(schedule.plannedTime)}
                            </Badge>
                            {schedule.alarmEnabled ? (
                              <Badge variant="taken">
                                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                                알림 ON
                              </Badge>
                            ) : (
                              <Badge variant="skipped">
                                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                                알림 OFF
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground break-words">
                            {schedule.timeSlot && `${TIME_SLOT_LABELS[schedule.timeSlot]} · `}
                            {schedule.scheduleType !== ScheduleType.INTERVAL_HOURS &&
                              schedule.mealTiming &&
                              `${MEAL_TIMING_LABELS[schedule.mealTiming]} · `}
                            {schedule.intervalHours && `매 ${schedule.intervalHours}시간 · `}
                            요일: {schedule.daysOfWeek.map((d) => DAY_OF_WEEK_LABELS[d]).join(', ')} ·{' '}
                            {schedule.startDate}
                            {schedule.endDate ? ` ~ ${schedule.endDate}` : ' ~ 계속'}
                          </p>
                        </div>

                        {canEdit && (
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditModal(schedule)}
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                              수정
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTarget(schedule)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              비활성화
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>

                  {canEdit && (
                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openCreateModalForMedication(group.medicationId)}
                      >
                        <Plus className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                        이 약물 시간 추가
                      </Button>
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <div
          role="tabpanel"
          aria-labelledby="schedule-tab-time"
          className="space-y-4"
        >
          {timeBuckets.map((bucket) => (
            <section
              key={bucket.key}
              aria-labelledby={`schedule-bucket-${bucket.key}`}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-2 px-1">
                <h3
                  id={`schedule-bucket-${bucket.key}`}
                  className="text-sm font-bold text-foreground"
                >
                  {bucket.label}
                </h3>
                <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {bucket.schedules.length}건
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {bucket.schedules.map((schedule) => (
                  <Card key={schedule.scheduleId}>
                    <CardHeader className="pb-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="min-w-0 break-words">
                              {schedule.medicationDisplayName}
                            </CardTitle>
                            {schedule.medicationGroupName && (
                              <Badge variant="default">{schedule.medicationGroupName}</Badge>
                            )}
                            <Badge>{SCHEDULE_TYPE_LABELS[schedule.scheduleType]}</Badge>
                            <Badge variant="outline">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {formatTimeForInput(schedule.plannedTime)}
                            </Badge>
                            {schedule.alarmEnabled ? (
                              <Badge variant="taken">
                                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                                알림 ON
                              </Badge>
                            ) : (
                              <Badge variant="skipped">
                                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                                알림 OFF
                              </Badge>
                            )}
                          </div>
                          <CardDescription>
                            {schedule.timeSlot && `${TIME_SLOT_LABELS[schedule.timeSlot]} · `}
                            {schedule.scheduleType !== ScheduleType.INTERVAL_HOURS &&
                              schedule.mealTiming &&
                              `${MEAL_TIMING_LABELS[schedule.mealTiming]} · `}
                            {schedule.intervalHours && `매 ${schedule.intervalHours}시간 · `}
                            요일: {schedule.daysOfWeek.map((d) => DAY_OF_WEEK_LABELS[d]).join(', ')} ·{' '}
                            {schedule.startDate}
                            {schedule.endDate ? ` ~ ${schedule.endDate}` : ' ~ 계속'}
                          </CardDescription>
                        </div>

                        {canEdit && (
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditModal(schedule)}
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                              수정
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTarget(schedule)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              비활성화
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardHeader>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <ScheduleFormModal
        open={isModalOpen}
        onOpenChange={handleModalOpenChange}
        profileId={profileId}
        medications={medications}
        defaultMedicationId={effectiveDefaultMedicationId}
        editingSchedule={effectiveEditingSchedule}
        onSaved={(saved, isNew) => {
          if (Array.isArray(saved)) {
            const firstName = saved[0]?.medicationDisplayName ?? '선택한 약물';
            onFeedback({
              type: 'success',
              text: `'${firstName}' 복약 스케줄 ${saved.length}건 일괄 등록 완료.`,
            });
            return;
          }
          onFeedback({
            type: 'success',
            text: isNew
              ? `'${saved.medicationDisplayName}' 복약 스케줄을 등록했습니다.`
              : `'${saved.medicationDisplayName}' 복약 스케줄을 수정했습니다.`,
          });
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="복약 스케줄 비활성화 확인"
        description={
          deleteTarget
            ? `'${deleteTarget.medicationDisplayName}' (${formatTimeForInput(deleteTarget.plannedTime)}) 스케줄을 비활성화합니다.`
            : undefined
        }
      >
        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            autoFocus
            data-autofocus="true"
            onClick={() => setDeleteTarget(null)}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (deleteTarget) {
                deleteMutation.mutate(deleteTarget.scheduleId);
              }
            }}
          >
            {deleteMutation.isPending ? '처리 중...' : '비활성화'}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
