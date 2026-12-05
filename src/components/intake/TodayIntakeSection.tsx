import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
  SkipForward,
  UserCheck,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { OfflineSyncBanner } from '@/components/intake/OfflineSyncBanner';
import { PrnIntakeSection } from '@/components/intake/PrnIntakeSection';
import { MedicationImage } from '@/components/medications/MedicationImage';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { IntakeChecklistSkeleton } from '@/components/ui/skeleton';
import { useOptionalAuth } from '@/lib/auth';
import {
  applyOptimisticDashboardToday,
  applyOptimisticIntakeLogs,
  applyOptimisticMedicationStock,
  applyOptimisticMonthlyCalendar,
  computeIntakeStockDeltas,
  invertStockDeltas,
  keepSameProfilePreviousData,
  restoreOptimisticIntakeItems,
} from '@/lib/optimistic-cache';
import {
  OFFLINE_QUEUED_BADGE_TEXT,
  applyOptimisticIntakeQueue,
  executeOrQueueBatchIntakeStatus,
  executeOrQueueIntakeStatus,
  formatManualSyncFeedback,
  formatQueuedBatchStatusFeedback,
  formatQueuedStatusFeedback,
  resolveQueueUserScope,
  useOfflineIntakeQueue,
} from '@/lib/offline-intake-queue';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import { cn } from '@/lib/utils';
import type { FamilyTodayDashboardResponse } from '@/services/dashboard.service';
import * as intakeService from '@/services/intake.service';
import {
  INTAKE_STATUS_META,
  formatIsoTime,
  getLocalDateString,
  type IntakeChecklistResponse,
  type IntakeLogItem,
  type UpdateIntakeStatusRequest,
} from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import {
  DOSAGE_UNIT_LABELS,
  isExternalMedication,
  type Medication,
} from '@/services/medication.service';
import { MEAL_TIMING_LABELS, TIME_SLOT_LABELS } from '@/services/schedule.service';
import { parseDateKey, type MonthlyCalendarResponse } from '@/services/statistics.service';
import { IntakeStatus, TimeSlot } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

interface TodayIntakeSectionProps {
  profileId: number;
  canEdit: boolean;
  highlightLogId?: number | null;
  highlightLogIds?: number[];
  highlightGroupName?: string | null;
  notificationType?: string | null;
  checkedByUserName?: string | null;
}

const MAX_SNOOZE_COUNT = 3;

function isActionablePendingStatus(status: IntakeStatus): boolean {
  return (
    status === IntakeStatus.PENDING ||
    status === IntakeStatus.SNOOZED ||
    status === IntakeStatus.MISSED
  );
}

type TimeSectionKey = TimeSlot | 'CUSTOM';

const TIME_SECTION_ORDER: readonly { key: TimeSectionKey; label: string }[] = [
  { key: TimeSlot.MORNING, label: '아침' },
  { key: TimeSlot.LUNCH, label: '점심' },
  { key: TimeSlot.DINNER, label: '저녁' },
  { key: TimeSlot.BEDTIME, label: '취침 전' },
  { key: 'CUSTOM', label: '직접 설정 시각' },
];

function renderStatusIcon(status: IntakeStatus) {
  switch (status) {
    case IntakeStatus.TAKEN:
      return <Check className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.MISSED:
      return <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.SKIPPED:
      return <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.SNOOZED:
      return <BellRing className="h-3.5 w-3.5" aria-hidden="true" />;
    default:
      return <Clock className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function TodayIntakeSection({
  profileId,
  canEdit,
  highlightLogId = null,
  highlightLogIds = [],
  highlightGroupName = null,
  notificationType = null,
  checkedByUserName = null,
}: TodayIntakeSectionProps) {
  const auth = useOptionalAuth();
  const userId = auth?.user?.userId ?? null;
  const queueUserScope = resolveQueueUserScope(auth);
  const queryClient = useQueryClient();
  const {
    queuedItems: queuedOfflineItems,
    isSyncing: isQueueSyncing,
    syncNow: syncOfflineQueueNow,
  } = useOfflineIntakeQueue({
    userId: queueUserScope,
    profileId,
    queryClient,
  });
  const todayDate = getLocalDateString();
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [pendingBatchSectionKeys, setPendingBatchSectionKeys] = useState<Set<TimeSectionKey>>(
    () => new Set(),
  );
  const [pendingLogCounts, setPendingLogCounts] = useState<Record<number, number>>({});
  const inFlightByProfileRef = useRef<Map<number, { count: number; needsRevalidate: boolean }>>(
    new Map(),
  );
  const [recentlyTakenLogIds, setRecentlyTakenLogIds] = useState<Set<number>>(() => new Set());

  const isLogPending = (logId: number) => (pendingLogCounts[logId] ?? 0) > 0;

  const adjustPendingLogIds = (logIds: readonly number[], delta: 1 | -1) => {
    if (logIds.length === 0) {
      return;
    }
    setPendingLogCounts((prev) => {
      const next = { ...prev };
      for (const id of logIds) {
        const updated = (next[id] ?? 0) + delta;
        if (updated > 0) {
          next[id] = updated;
        } else {
          delete next[id];
        }
      }
      return next;
    });
  };

  interface OptimisticIntakeContext {
    targetProfileId: number;
    targetDate: string;
    activeChecklistKey: readonly ['intake-logs', number, string];
    activeMedsKey: readonly ['medications', number];
    dashboardKey: readonly ['dashboard', 'today'];
    calendarKey: readonly ['statistics', number, 'calendar', number, number] | null;
    previousItemsByLogId: Map<number, IntakeLogItem>;
    stockDeltas: Map<number, number>;
  }

  const startOptimisticIntakeMutation = async (
    targetLogIds: readonly number[],
    nextStatus: 'TAKEN' | 'SKIPPED' | 'PENDING',
  ): Promise<OptimisticIntakeContext> => {
    const targetProfileId = profileId;
    const targetDate = selectedDate;
    const tracker = inFlightByProfileRef.current.get(targetProfileId) ?? {
      count: 0,
      needsRevalidate: false,
    };
    tracker.count += 1;
    inFlightByProfileRef.current.set(targetProfileId, tracker);
    adjustPendingLogIds(targetLogIds, 1);

    const activeChecklistKey = ['intake-logs', targetProfileId, targetDate] as const;
    const activeMedsKey = ['medications', targetProfileId] as const;
    const dashboardKey = ['dashboard', 'today'] as const;
    const parsedDate = parseDateKey(targetDate);
    const calendarKey = parsedDate
      ? (['statistics', targetProfileId, 'calendar', parsedDate.year, parsedDate.month] as const)
      : null;

    await Promise.all([
      queryClient.cancelQueries({ queryKey: activeChecklistKey }),
      queryClient.cancelQueries({ queryKey: activeMedsKey }),
      queryClient.cancelQueries({ queryKey: dashboardKey }),
      ...(calendarKey ? [queryClient.cancelQueries({ queryKey: calendarKey })] : []),
    ]);

    const currentChecklist =
      queryClient.getQueryData<IntakeChecklistResponse>(activeChecklistKey);
    const targetIdSet = new Set(targetLogIds);
    const previousItemsByLogId = new Map<number, IntakeLogItem>();
    for (const item of currentChecklist?.logs ?? []) {
      if (targetIdSet.has(item.logId)) {
        previousItemsByLogId.set(item.logId, item);
      }
    }

    const actorName = auth?.user?.name ?? null;
    const stockDeltas = currentChecklist
      ? computeIntakeStockDeltas(currentChecklist.logs, targetLogIds, nextStatus)
      : new Map<number, number>();
    const nextChecklist = applyOptimisticIntakeLogs(
      currentChecklist,
      targetLogIds,
      nextStatus,
      actorName,
    );

    if (nextChecklist) {
      queryClient.setQueryData(activeChecklistKey, nextChecklist);
    }
    if (calendarKey && nextChecklist) {
      queryClient.setQueryData<MonthlyCalendarResponse>(calendarKey, (current) =>
        applyOptimisticMonthlyCalendar(current, targetDate, nextChecklist.summary),
      );
    }
    if (stockDeltas.size > 0) {
      queryClient.setQueryData<Medication[]>(activeMedsKey, (current) =>
        applyOptimisticMedicationStock(current, stockDeltas),
      );
    }
    if (targetDate === getLocalDateString() && nextChecklist) {
      queryClient.setQueryData<FamilyTodayDashboardResponse>(dashboardKey, (current) =>
        applyOptimisticDashboardToday(current, targetProfileId, nextChecklist),
      );
    }
    if (nextStatus === 'TAKEN') {
      triggerTakenPop(targetLogIds);
    }

    return {
      targetProfileId,
      targetDate,
      activeChecklistKey,
      activeMedsKey,
      dashboardKey,
      calendarKey,
      previousItemsByLogId,
      stockDeltas,
    };
  };

  const rollbackOptimisticIntake = (context: OptimisticIntakeContext | undefined) => {
    if (!context) {
      return;
    }

    let restoredChecklist: IntakeChecklistResponse | undefined;
    if (context.previousItemsByLogId.size > 0) {
      queryClient.setQueryData<IntakeChecklistResponse>(context.activeChecklistKey, (current) => {
        const next = restoreOptimisticIntakeItems(current, context.previousItemsByLogId);
        restoredChecklist = next;
        return next;
      });
    }

    if (context.stockDeltas.size > 0) {
      const invertedDeltas = invertStockDeltas(context.stockDeltas);
      queryClient.setQueryData<Medication[]>(context.activeMedsKey, (current) =>
        applyOptimisticMedicationStock(current, invertedDeltas),
      );
    }

    if (restoredChecklist) {
      if (context.calendarKey) {
        queryClient.setQueryData<MonthlyCalendarResponse>(context.calendarKey, (current) =>
          applyOptimisticMonthlyCalendar(current, context.targetDate, restoredChecklist?.summary),
        );
      }
      if (context.targetDate === getLocalDateString()) {
        queryClient.setQueryData<FamilyTodayDashboardResponse>(context.dashboardKey, (current) =>
          applyOptimisticDashboardToday(current, context.targetProfileId, restoredChecklist),
        );
      }
    }
  };

  const settleOptimisticIntakeMutation = async (
    targetLogIds: readonly number[],
    isQueued: boolean,
    context: OptimisticIntakeContext | undefined,
  ) => {
    adjustPendingLogIds(targetLogIds, -1);
    const targetProfileId = context?.targetProfileId ?? profileId;
    const tracker = inFlightByProfileRef.current.get(targetProfileId);
    if (tracker) {
      if (!isQueued) {
        tracker.needsRevalidate = true;
      }
      tracker.count = Math.max(0, tracker.count - 1);
      if (tracker.count > 0) {
        return;
      }
      const shouldRevalidate = tracker.needsRevalidate;
      inFlightByProfileRef.current.delete(targetProfileId);
      if (!shouldRevalidate) {
        return;
      }
    } else if (isQueued) {
      return;
    }

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['intake-logs', targetProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['medications', targetProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['statistics', targetProfileId] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
    ]);
  };

  const triggerTakenPop = (logIds: readonly number[]) => {
    if (logIds.length === 0) {
      return;
    }
    setRecentlyTakenLogIds((prev) => {
      const next = new Set(prev);
      for (const id of logIds) {
        next.add(id);
      }
      return next;
    });
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        setRecentlyTakenLogIds((prev) => {
          const next = new Set(prev);
          for (const id of logIds) {
            next.delete(id);
          }
          return next;
        });
      }, 480);
    }
  };

  const checklistQueryKey = ['intake-logs', profileId, selectedDate] as const;

  const checklistQuery = useQuery({
    queryKey: checklistQueryKey,
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'intake-logs', variant: selectedDate },
        fetcher: () => intakeService.getIntakeLogs(profileId, selectedDate),
      }),
    placeholderData: keepSameProfilePreviousData<IntakeChecklistResponse>(profileId),
  });

  const medicationsQuery = useQuery({
    queryKey: ['medications', profileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'medications', variant: 'active' },
        fetcher: () => medicationService.getMedications(profileId, true),
      }),
  });

  const medicationsById = useMemo(() => {
    const map = new Map<number, Medication>();
    for (const med of medicationsQuery.data ?? []) {
      map.set(med.medicationId, med);
    }
    return map;
  }, [medicationsQuery.data]);

  const highlightedIdSet = useMemo(() => {
    const ids = new Set<number>();
    if (highlightLogId !== null && highlightLogId > 0) {
      ids.add(highlightLogId);
    }
    for (const id of highlightLogIds) {
      if (Number.isInteger(id) && id > 0) {
        ids.add(id);
      }
    }
    return ids;
  }, [highlightLogId, highlightLogIds]);

  const normalizedHighlightGroup = highlightGroupName?.trim() || null;
  const normalizedCheckedByUserName = checkedByUserName?.trim() || null;
  const isCaregiverTakenAlert = notificationType === 'CAREGIVER_TAKEN_ALERT';

  const statusMutation = useMutation({
    mutationKey: ['intake-status', profileId],
    mutationFn: ({ logId, payload }: { logId: number; payload: UpdateIntakeStatusRequest }) =>
      executeOrQueueIntakeStatus({
        userId: queueUserScope,
        profileId,
        logId,
        payload,
      }),
    onMutate: ({ logId, payload }) => startOptimisticIntakeMutation([logId], payload.status),
    onSuccess: (outcome, _variables, context) => {
      if (outcome.kind === 'queued') {
        // 오프라인 큐 오버레이(applyOptimisticIntakeQueue)와 이중 반영을 막기 위해 해당 logId만 정밀 원복
        rollbackOptimisticIntake(context);
        setFeedback(formatQueuedStatusFeedback(outcome.queuedItem.status));
        return;
      }

      const result = outcome.result;
      const remainingText =
        result.medicationRemainingQuantity !== null
          ? ` (잔여 수량: ${result.medicationRemainingQuantity})`
          : '';
      const lowStockText = result.lowStockWarning ? ' · 잔여 수량이 부족합니다.' : '';

      if (result.currentStatus === IntakeStatus.TAKEN) {
        setFeedback({
          type: 'success',
          text: `복용을 기록했습니다.${remainingText}${lowStockText}`,
        });
      } else if (result.currentStatus === IntakeStatus.SKIPPED) {
        setFeedback({
          type: 'success',
          text: '이번 복약을 건너뛰기로 기록했습니다.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: `복용 대기 상태로 되돌렸습니다.${remainingText}`,
        });
      }
    },
    onError: (error, _variables, context) => {
      rollbackOptimisticIntake(context);
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '복약 상태 변경에 실패했습니다.'),
      });
    },
    onSettled: async (outcome, _error, variables, context) => {
      await settleOptimisticIntakeMutation(
        [variables.logId],
        outcome?.kind === 'queued',
        context,
      );
    },
  });

  const batchStatusMutation = useMutation({
    mutationKey: ['intake-status', profileId],
    mutationFn: ({ logIds }: { sectionKey: TimeSectionKey; logIds: number[] }) =>
      executeOrQueueBatchIntakeStatus({
        userId: queueUserScope,
        profileId,
        payload: {
          logIds,
          status: 'TAKEN',
        },
      }),
    onMutate: async ({ sectionKey, logIds }) => {
      setPendingBatchSectionKeys((prev) => new Set(prev).add(sectionKey));
      return startOptimisticIntakeMutation(logIds, 'TAKEN');
    },
    onSuccess: (outcome, _variables, context) => {
      if (outcome.kind === 'queued') {
        rollbackOptimisticIntake(context);
        setFeedback(formatQueuedBatchStatusFeedback(outcome.queuedItems.length, 'TAKEN'));
        return;
      }

      const result = outcome.result;
      const hasLowStock = result.items.some((item) => item.lowStockWarning);
      const lowStockText = hasLowStock ? ' · 잔여 수량이 부족한 약물이 있습니다.' : '';

      if (result.updatedCount > 0 && result.skippedCount > 0) {
        setFeedback({
          type: 'success',
          text: `${result.updatedCount}건 복용을 기록했습니다. (${result.skippedCount}건은 이미 반영됨)${lowStockText}`,
        });
      } else if (result.updatedCount > 0) {
        setFeedback({
          type: 'success',
          text: `${result.updatedCount}건 모두 복용을 기록했습니다.${lowStockText}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `선택한 ${result.skippedCount}건은 이미 복용 완료 상태입니다.${lowStockText}`,
        });
      }
    },
    onError: (error, _variables, context) => {
      rollbackOptimisticIntake(context);
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '일괄 복약 상태 변경에 실패했습니다.'),
      });
    },
    onSettled: async (outcome, _error, variables, context) => {
      setPendingBatchSectionKeys((prev) => {
        const next = new Set(prev);
        next.delete(variables.sectionKey);
        return next;
      });
      await settleOptimisticIntakeMutation(
        variables.logIds,
        outcome?.kind === 'queued',
        context,
      );
    },
  });

  const snoozeMutation = useMutation({
    mutationFn: async ({ logId, snoozeMinutes }: { logId: number; snoozeMinutes: 10 | 30 }) => {
      const offlineMessage = assertOnlineForUnsupportedAction('다시 알림 설정');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return intakeService.snoozeIntake(profileId, logId, { snoozeMinutes });
    },
    onMutate: ({ logId }) => {
      adjustPendingLogIds([logId], 1);
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] });
      setFeedback({
        type: 'success',
        text: `${result.snoozeCount}/${result.maxSnoozeCount}회 다시 알림이 설정되었습니다. (${formatIsoTime(result.nextSnoozeAt)})`,
      });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '다시 알림 설정',
          '다시 알림 설정에 실패했습니다.',
        ),
      });
    },
    onSettled: (_data, _error, variables) => {
      adjustPendingLogIds([variables.logId], -1);
    },
  });

  const optimistic = useMemo(
    () => applyOptimisticIntakeQueue(checklistQuery.data, queuedOfflineItems),
    [checklistQuery.data, queuedOfflineItems],
  );

  const sortedLogs = useMemo(
    () => optimistic.logs.toSorted((a, b) => a.scheduledDateTime.localeCompare(b.scheduledDateTime)),
    [optimistic.logs],
  );

  const groupedSections = useMemo(() => {
    const buckets = new Map<TimeSectionKey, IntakeLogItem[]>();
    for (const section of TIME_SECTION_ORDER) {
      buckets.set(section.key, []);
    }
    for (const log of sortedLogs) {
      const key: TimeSectionKey = log.timeSlot ?? 'CUSTOM';
      buckets.get(key)!.push(log);
    }
    return TIME_SECTION_ORDER.map((section) => ({
      ...section,
      logs: buckets.get(section.key) ?? [],
    })).filter((section) => section.logs.length > 0);
  }, [sortedLogs]);

  const matchedBundleCount = useMemo(() => {
    if (highlightedIdSet.size > 0) {
      return highlightedIdSet.size;
    }
    if (normalizedHighlightGroup) {
      return sortedLogs.filter(
        (log) =>
          (log.medicationGroupName ?? medicationsById.get(log.medicationId)?.groupName ?? null) ===
          normalizedHighlightGroup,
      ).length;
    }
    return 0;
  }, [highlightedIdSet, normalizedHighlightGroup, sortedLogs, medicationsById]);

  const showBundleBanner =
    !isCaregiverTakenAlert && (highlightedIdSet.size >= 2 || normalizedHighlightGroup !== null);

  const caregiverTakenBannerText = useMemo(() => {
    const actor = normalizedCheckedByUserName ? `${normalizedCheckedByUserName}님이` : '가족 보호자가';
    if (matchedBundleCount >= 2 && normalizedHighlightGroup) {
      return `${actor} '${normalizedHighlightGroup}' 그룹 ${matchedBundleCount}건의 복약 완료를 기록했습니다.`;
    }
    if (matchedBundleCount >= 2) {
      return `${actor} ${matchedBundleCount}건의 복약 완료를 기록했습니다.`;
    }
    if (normalizedHighlightGroup) {
      return `${actor} '${normalizedHighlightGroup}' 그룹 복약 완료를 기록했습니다.`;
    }
    return `${actor} 복약 완료를 기록했습니다.`;
  }, [matchedBundleCount, normalizedCheckedByUserName, normalizedHighlightGroup]);

  const summary = optimistic.summary;

  const handleBatchTaken = (sectionKey: TimeSectionKey, logs: readonly IntakeLogItem[]) => {
    const actionableLogIds = logs
      .filter((log) => isActionablePendingStatus(log.status) && !isLogPending(log.logId))
      .map((log) => log.logId);
    if (actionableLogIds.length === 0) {
      return;
    }
    setFeedback(null);
    batchStatusMutation.mutate({ sectionKey, logIds: actionableLogIds });
  };

  const handleStatusChange = (log: IntakeLogItem, status: 'TAKEN' | 'SKIPPED' | 'PENDING') => {
    if (isLogPending(log.logId)) {
      return;
    }
    setFeedback(null);
    statusMutation.mutate({
      logId: log.logId,
      payload: { status },
    });
  };

  const handleSnooze = (log: IntakeLogItem, snoozeMinutes: 10 | 30) => {
    if (isLogPending(log.logId)) {
      return;
    }
    setFeedback(null);
    snoozeMutation.mutate({
      logId: log.logId,
      snoozeMinutes,
    });
  };

  return (
    <section className="space-y-4" aria-label="오늘의 복약 체크리스트">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <CardTitle>오늘의 복약 체크리스트</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                ariaLabel="조회 날짜"
                value={selectedDate}
                onChange={(nextDate) => {
                  setFeedback(null);
                  setSelectedDate(nextDate || todayDate);
                }}
                presets={[{ label: '오늘', value: todayDate }]}
                className="w-auto min-h-11 min-w-[168px]"
              />
              {selectedDate !== todayDate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFeedback(null);
                    setSelectedDate(todayDate);
                  }}
                >
                  오늘
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        {summary && (
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 gap-2.5 @[28rem]:grid-cols-3 @[42rem]:grid-cols-5">
              <div className="rounded-xl bg-subtle px-3 py-2.5">
                <span className="block text-sm text-caption">전체</span>
                <span className="text-xl font-bold tabular-nums text-foreground">{summary.totalCount}건</span>
              </div>
              <div className="rounded-xl bg-taken-bg px-3 py-2.5">
                <span className="block text-sm text-taken-fg">복용 완료</span>
                <span className="text-xl font-bold tabular-nums text-taken-fg">{summary.takenCount}건</span>
              </div>
              <div className="rounded-xl bg-pending-bg px-3 py-2.5">
                <span className="block text-sm text-pending-fg">복용 대기</span>
                <span className="text-xl font-bold tabular-nums text-pending-fg">{summary.pendingCount}건</span>
              </div>
              <div className="rounded-xl bg-snoozed-bg px-3 py-2.5">
                <span className="block text-sm text-snoozed-fg">다시 알림</span>
                <span className="text-xl font-bold tabular-nums text-snoozed-fg">{summary.snoozedCount}건</span>
              </div>
              <div className="rounded-xl bg-missed-bg px-3 py-2.5">
                <span className="block text-sm text-missed-fg">미복용/건너뜀</span>
                <span className="text-xl font-bold tabular-nums text-missed-fg">
                  {summary.missedCount + summary.skippedCount}건
                </span>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {isCaregiverTakenAlert && (
        <div
          role="region"
          aria-label="대리 복약 완료 알림 안내"
          className="flex items-start gap-2.5 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg"
        >
          <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{caregiverTakenBannerText}</span>
        </div>
      )}

      {showBundleBanner && (
        <div
          role="region"
          aria-label="묶음 복약 알림 안내"
          className="flex items-start gap-2.5 rounded-xl border border-primary/40 bg-sage/50 px-4 py-3 text-sm font-medium text-sage-foreground"
        >
          <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">
            {normalizedHighlightGroup
              ? `묶음 복약 알림 ('${normalizedHighlightGroup}' 그룹${matchedBundleCount > 0 ? ` · ${matchedBundleCount}건` : ''})으로 이동했습니다. 강조 표시된 약물을 확인해 주세요.`
              : `동시간대 묶음 복약 알림(${matchedBundleCount}건)으로 이동했습니다. 강조 표시된 약물을 확인해 주세요.`}
          </span>
        </div>
      )}

      <OfflineSyncBanner
        pendingCount={queuedOfflineItems.length}
        isSyncing={isQueueSyncing}
        onSyncNow={() => {
          void syncOfflineQueueNow().then((res) => {
            setFeedback(formatManualSyncFeedback(res));
          });
        }}
      />

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'error'
              ? 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
              : 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
          }
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
        </div>
      )}

      {!canEdit && (
        <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
          현재 프로필은 읽기 전용(VIEWER) 권한입니다. 복약 체크 및 다시 알림 변경은 편집 권한이
          있는 보호자만 가능합니다.
        </div>
      )}

      {checklistQuery.isLoading ? (
        <IntakeChecklistSkeleton label="오늘의 복약 일정을 불러오는 중입니다..." />
      ) : checklistQuery.isError ? (
        <Card>
          <CardContent role="alert" className="py-8 text-center text-sm text-missed-fg">
            {getErrorMessage(checklistQuery.error, '오늘의 복약 일정을 불러오지 못했습니다.')}
          </CardContent>
        </Card>
      ) : sortedLogs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p className="text-base font-semibold text-foreground">
              예정된 복약 일정이 없습니다.
            </p>
            <p className="text-sm text-muted-foreground">
              복용 약물 화면에서 약물과 하이브리드 스케줄을 등록하면 오늘의 체크리스트가
              자동 생성됩니다.
            </p>
            <Link
              to="/medications"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              약물·스케줄 관리로 이동
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {groupedSections.map((section) => {
            const actionableLogs = section.logs.filter((log) =>
              isActionablePendingStatus(log.status),
            );
            const showBatchTakenButton = canEdit && actionableLogs.length >= 2;
            const isSectionBatchPending = pendingBatchSectionKeys.has(section.key);
            const isSectionBatchDisabled =
              isSectionBatchPending || actionableLogs.some((log) => isLogPending(log.logId));
            const externalActionableCount = actionableLogs.filter((log) => {
              const med = medicationsById.get(log.medicationId);
              return isExternalMedication({
                administrationRoute: log.administrationRoute ?? med?.administrationRoute,
                dosageUnit: log.dosageUnit,
                displayName: log.medicationDisplayName,
                itemName: med?.drugInfo?.itemName,
                groupName: log.medicationGroupName ?? med?.groupName,
              });
            }).length;
            const batchActionLabel =
              externalActionableCount === 0
                ? `${actionableLogs.length}건 모두 먹었어요`
                : externalActionableCount === actionableLogs.length
                  ? `${actionableLogs.length}건 모두 사용했어요`
                  : `${actionableLogs.length}건 모두 완료했어요`;

            return (
              <section
                key={section.key}
                aria-labelledby={`intake-slot-heading-${section.key}`}
                className="space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span
                      id={`intake-slot-heading-${section.key}`}
                      className="text-base font-bold text-foreground"
                    >
                      {section.label}
                    </span>
                    <span className="rounded-full bg-subtle px-2.5 py-0.5 text-sm font-medium text-muted-foreground">
                      {section.logs.length}건
                    </span>
                  </div>
                  {showBatchTakenButton && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isSectionBatchDisabled}
                      aria-busy={isSectionBatchPending}
                      onClick={() => handleBatchTaken(section.key, section.logs)}
                    >
                      <CheckCheck className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                      {isSectionBatchPending ? '일괄 처리 중...' : batchActionLabel}
                    </Button>
                  )}
                </div>

                <div className="space-y-3">
                  {section.logs.map((log, logIndex) => {
                    const statusMeta = INTAKE_STATUS_META[log.status];
                    const medication = medicationsById.get(log.medicationId);
                    const displayGroupName = log.medicationGroupName ?? medication?.groupName ?? null;
                    const etcOtcName = medication?.drugInfo?.etcOtcName ?? null;
                    const itemImageUrl = medication?.drugInfo?.itemImageUrl ?? null;
                    const instructionsMemo = medication?.instructionsMemo ?? null;
                    const isExternal = isExternalMedication({
                      administrationRoute: log.administrationRoute ?? medication?.administrationRoute,
                      dosageUnit: log.dosageUnit,
                      displayName: log.medicationDisplayName,
                      itemName: medication?.drugInfo?.itemName,
                      groupName: displayGroupName,
                    });

                    const isActionablePending = isActionablePendingStatus(log.status);
                  const isCompletedOrSkipped =
                    log.status === IntakeStatus.TAKEN || log.status === IntakeStatus.SKIPPED;
                  const snoozeLimitReached = log.snoozeCount >= MAX_SNOOZE_COUNT;
                  const isLogBusy = isLogPending(log.logId);
                  const isHighlighted =
                    highlightedIdSet.size > 0
                      ? highlightedIdSet.has(log.logId)
                      : normalizedHighlightGroup !== null &&
                        displayGroupName === normalizedHighlightGroup;
                  const isRecentlyTaken = recentlyTakenLogIds.has(log.logId);

                  return (
                    <Card
                      key={log.logId}
                      data-highlighted={isHighlighted ? 'true' : undefined}
                      style={{ ['--stagger-index' as string]: logIndex }}
                      className={cn(
                        'yakieum-enter',
                        isHighlighted && 'border-primary ring-2 ring-primary',
                      )}
                    >
                      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <MedicationImage
                            src={itemImageUrl}
                            alt={medication?.drugInfo?.itemName ?? log.medicationDisplayName}
                            className="h-12 w-16 shrink-0 rounded-xl border border-border-subtle object-cover"
                          />

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-lg font-bold tabular-nums text-foreground">
                                {formatIsoTime(log.scheduledDateTime)}
                              </span>
                              {displayGroupName && (
                                <Badge variant="default">{displayGroupName}</Badge>
                              )}
                              {log.timeSlot && (
                                <span className="rounded-lg bg-subtle px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                                  {TIME_SLOT_LABELS[log.timeSlot]}
                                </span>
                              )}
                              {log.mealTiming && (
                                <span className="rounded-lg bg-subtle px-2.5 py-0.5 text-xs font-medium text-caption">
                                  {MEAL_TIMING_LABELS[log.mealTiming]}
                                </span>
                              )}
                              {etcOtcName && <Badge variant="outline">{etcOtcName}</Badge>}
                              <Badge
                                variant={statusMeta.badgeVariant}
                                className={cn(isRecentlyTaken && 'yakieum-intake-pop')}
                              >
                                {renderStatusIcon(log.status)}
                                {statusMeta.label}
                              </Badge>
                              {optimistic.queuedLogIds.has(log.logId) && (
                                <Badge variant="warning">{OFFLINE_QUEUED_BADGE_TEXT}</Badge>
                              )}
                            </div>

                            <div className="min-w-0">
                              <h3 className="text-lg font-bold text-foreground break-words">
                                {log.medicationDisplayName}
                              </h3>
                              <p className="text-base text-muted-foreground">
                                {isExternal ? '1회 사용량' : '1회 복용량'}: {log.dosageAmount}{' '}
                                {DOSAGE_UNIT_LABELS[log.dosageUnit]}
                              </p>
                              {instructionsMemo && (
                                <p className="mt-0.5 text-sm text-muted-foreground break-words">
                                  {isExternal ? '사용 목적' : '복용 목적'}: {instructionsMemo}
                                </p>
                              )}
                            </div>

                            {log.status === IntakeStatus.SNOOZED && log.nextSnoozeAt && (
                              <p className="text-sm font-medium text-snoozed-fg">
                                다시 알림 ({log.snoozeCount}/{MAX_SNOOZE_COUNT}) · 다음 알림{' '}
                                {formatIsoTime(log.nextSnoozeAt)}
                              </p>
                            )}

                            {log.checkedByUserName && (
                              <p className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-sm font-medium text-muted-foreground">
                                <UserCheck className="h-4 w-4 shrink-0 text-icon-muted" aria-hidden="true" />
                                <span className="min-w-0 break-words">
                                  체크: {log.checkedByUserName}
                                  {log.actualTakenAt ? ` (${formatIsoTime(log.actualTakenAt)})` : ''}
                                </span>
                              </p>
                            )}

                            {log.note && (
                              <p className="text-sm text-caption break-words">메모: {log.note}</p>
                            )}
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                            {isActionablePending && (
                              <>
                                <Button
                                  type="button"
                                  disabled={isLogBusy}
                                  onClick={() => handleStatusChange(log, 'TAKEN')}
                                  className="min-h-12 w-full sm:w-auto sm:min-w-36"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  {isExternal ? '사용했어요' : '먹었어요'}
                                </Button>
                                <div className="flex flex-wrap gap-2">
                                  {log.status !== IntakeStatus.MISSED && (
                                    <>
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        disabled={isLogBusy || snoozeLimitReached}
                                        onClick={() => handleSnooze(log, 10)}
                                      >
                                        10분 후
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        disabled={isLogBusy || snoozeLimitReached}
                                        onClick={() => handleSnooze(log, 30)}
                                      >
                                        30분 후
                                      </Button>
                                    </>
                                  )}
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isLogBusy}
                                    onClick={() => handleStatusChange(log, 'SKIPPED')}
                                  >
                                    건너뛰기
                                  </Button>
                                </div>
                                {log.status !== IntakeStatus.MISSED && snoozeLimitReached && (
                                  <span className="text-xs font-medium text-snoozed-fg">
                                    다시 알림 {MAX_SNOOZE_COUNT}회 한도에 도달했습니다.
                                  </span>
                                )}
                              </>
                            )}

                            {isCompletedOrSkipped && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isLogBusy}
                                onClick={() => handleStatusChange(log, 'PENDING')}
                              >
                                <RotateCcw className="h-3.5 w-3.5 text-icon-muted" aria-hidden="true" />
                                {isExternal ? '사용 취소' : '복용 취소'}
                              </Button>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      )}

      <PrnIntakeSection
        profileId={profileId}
        selectedDate={selectedDate}
        canEdit={canEdit}
        medications={medicationsQuery.data ?? []}
      />
    </section>
  );
}
