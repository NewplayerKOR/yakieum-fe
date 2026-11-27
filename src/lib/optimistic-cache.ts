import type { FamilyTodayDashboardResponse } from '@/services/dashboard.service';
import type {
  IntakeChecklistResponse,
  IntakeLogItem,
  IntakeSummary,
} from '@/services/intake.service';
import type { Medication } from '@/services/medication.service';
import type { InAppNotificationListResponse } from '@/services/notification.service';
import type { CalendarDaySummary, MonthlyCalendarResponse } from '@/services/statistics.service';
import { DailyCalendarBadge, IntakeStatus } from '@/types/enums';

export type OptimisticIntakeTargetStatus = 'TAKEN' | 'SKIPPED' | 'PENDING';

/**
 * 동일 `profileId` 범위 내 날짜·월·필터 전환 시에만 직전 데이터를 유지해
 * 로딩 깜빡임을 제거하고, 서로 다른 가족 프로필 전환 시 타인 약물이 순간 표시되는 사고를 방지한다.
 */
export function keepSameProfilePreviousData<T>(profileId: number | null) {
  return (
    previousData: T | undefined,
    previousQuery: { queryKey: readonly unknown[] } | undefined,
  ): T | undefined => {
    if (profileId === null || !previousQuery) {
      return undefined;
    }
    return previousQuery.queryKey[1] === profileId ? previousData : undefined;
  };
}

/** 복약 로그 목록으로부터 6종 요약 통계를 재계산한다. */
export function recomputeIntakeSummary(logs: readonly IntakeLogItem[]): IntakeSummary {
  const summary: IntakeSummary = {
    totalCount: logs.length,
    takenCount: 0,
    pendingCount: 0,
    snoozedCount: 0,
    skippedCount: 0,
    missedCount: 0,
  };

  for (const log of logs) {
    if (log.status === IntakeStatus.TAKEN) summary.takenCount += 1;
    else if (log.status === IntakeStatus.PENDING) summary.pendingCount += 1;
    else if (log.status === IntakeStatus.SNOOZED) summary.snoozedCount += 1;
    else if (log.status === IntakeStatus.SKIPPED) summary.skippedCount += 1;
    else if (log.status === IntakeStatus.MISSED) summary.missedCount += 1;
  }

  return summary;
}

/** 복약 상태 변경에 따른 약물별 잔여 수량 증감(`medicationId -> delta`)을 계산한다. */
export function computeIntakeStockDeltas(
  logs: readonly IntakeLogItem[],
  targetLogIds: readonly number[],
  nextStatus: OptimisticIntakeTargetStatus,
): Map<number, number> {
  const targetSet = new Set(targetLogIds);
  const deltas = new Map<number, number>();

  for (const log of logs) {
    if (!targetSet.has(log.logId)) {
      continue;
    }
    let delta = 0;
    if (log.status !== IntakeStatus.TAKEN && nextStatus === 'TAKEN') {
      delta = -log.dosageAmount;
    } else if (log.status === IntakeStatus.TAKEN && nextStatus !== 'TAKEN') {
      delta = log.dosageAmount;
    }
    if (delta !== 0) {
      deltas.set(log.medicationId, (deltas.get(log.medicationId) ?? 0) + delta);
    }
  }

  return deltas;
}

/** 약물별 잔여 수량 증감 Map의 부호를 반전해 개별 롤백용 역연산 Map을 생성한다. */
export function invertStockDeltas(
  deltas: ReadonlyMap<number, number>,
): Map<number, number> {
  const inverted = new Map<number, number>();
  for (const [medicationId, delta] of deltas.entries()) {
    if (delta !== 0) {
      inverted.set(medicationId, -delta);
    }
  }
  return inverted;
}

/**
 * 현재 체크리스트 캐시에서 실패·취소된 특정 `logId` 항목만 직전 스냅샷으로 정밀 원복하고
 * `summary`를 재계산한다. 동시 진행 중인 다른 `logId`의 낙관적·확정 상태는 보존한다.
 */
export function restoreOptimisticIntakeItems(
  current: IntakeChecklistResponse | undefined,
  previousItemsByLogId: ReadonlyMap<number, IntakeLogItem>,
): IntakeChecklistResponse | undefined {
  if (!current || previousItemsByLogId.size === 0) {
    return current;
  }

  let changed = false;
  const nextLogs = current.logs.map((log) => {
    const previous = previousItemsByLogId.get(log.logId);
    if (!previous) {
      return log;
    }
    changed = true;
    return previous;
  });

  if (!changed) {
    return current;
  }

  return {
    ...current,
    logs: nextLogs,
    summary: recomputeIntakeSummary(nextLogs),
  };
}

/** 체크리스트 캐시에 단건·일괄 복약 상태 변경을 0ms 낙관적 반영한다. */
export function applyOptimisticIntakeLogs(
  prev: IntakeChecklistResponse | undefined,
  targetLogIds: readonly number[],
  nextStatus: OptimisticIntakeTargetStatus,
  actorName: string | null,
  nowIso: string = new Date().toISOString(),
): IntakeChecklistResponse | undefined {
  if (!prev || targetLogIds.length === 0) {
    return prev;
  }

  const targetSet = new Set(targetLogIds);
  let changed = false;

  const nextLogs = prev.logs.map((log) => {
    if (!targetSet.has(log.logId)) {
      return log;
    }
    changed = true;
    const mappedStatus = nextStatus as IntakeStatus;
    return {
      ...log,
      status: mappedStatus,
      actualTakenAt: nextStatus === 'TAKEN' ? nowIso : null,
      checkedByUserName:
        nextStatus === 'PENDING' ? null : (actorName ?? log.checkedByUserName),
      nextSnoozeAt: nextStatus === 'PENDING' ? log.nextSnoozeAt : null,
    };
  });

  if (!changed) {
    return prev;
  }

  return {
    ...prev,
    logs: nextLogs,
    summary: recomputeIntakeSummary(nextLogs),
  };
}

/** 갱신된 체크리스트를 기준으로 가족 오늘 대시보드 캐시의 해당 프로필 수치를 즉시 동기화한다. */
export function applyOptimisticDashboardToday(
  prev: FamilyTodayDashboardResponse | undefined,
  profileId: number,
  updatedChecklist: IntakeChecklistResponse | undefined,
): FamilyTodayDashboardResponse | undefined {
  if (!prev || !updatedChecklist) {
    return prev;
  }

  const summary = updatedChecklist.summary;
  const nextPendingLog = updatedChecklist.logs
    .filter(
      (log) => log.status === IntakeStatus.PENDING || log.status === IntakeStatus.SNOOZED,
    )
    .toSorted((a, b) => a.scheduledDateTime.localeCompare(b.scheduledDateTime))[0];

  const adherenceRate =
    summary.totalCount > 0 ? Math.round((summary.takenCount / summary.totalCount) * 1000) / 10 : 0;

  let matched = false;
  const nextProfiles = prev.profiles.map((profile) => {
    if (profile.profileId !== profileId) {
      return profile;
    }
    matched = true;
    return {
      ...profile,
      totalCount: summary.totalCount,
      takenCount: summary.takenCount,
      pendingCount: summary.pendingCount,
      snoozedCount: summary.snoozedCount,
      missedCount: summary.missedCount,
      skippedCount: summary.skippedCount,
      adherenceRate,
      nextPendingTime: nextPendingLog ? nextPendingLog.scheduledDateTime : null,
    };
  });

  if (!matched) {
    return prev;
  }

  const totalPendingCount = nextProfiles.reduce(
    (sum, item) => sum + item.pendingCount + item.snoozedCount,
    0,
  );
  const totalMissedCount = nextProfiles.reduce((sum, item) => sum + item.missedCount, 0);

  return {
    ...prev,
    totalPendingCount,
    totalMissedCount,
    profiles: nextProfiles,
  };
}

/** 약물 목록 캐시의 잔여 수량을 낙관적으로 증감한다. */
export function applyOptimisticMedicationStock(
  prev: Medication[] | undefined,
  stockDeltas: ReadonlyMap<number, number>,
): Medication[] | undefined {
  if (!prev || stockDeltas.size === 0) {
    return prev;
  }

  let changed = false;
  const next = prev.map((med) => {
    const delta = stockDeltas.get(med.medicationId);
    if (!delta || med.remainingQuantity === null) {
      return med;
    }
    changed = true;
    const nextQty = Math.max(0, Math.round((med.remainingQuantity + delta) * 100) / 100);
    return {
      ...med,
      remainingQuantity: nextQty,
    };
  });

  return changed ? next : prev;
}

function resolveDailyCalendarBadge(summary: IntakeSummary): DailyCalendarBadge {
  if (summary.totalCount <= 0) {
    return DailyCalendarBadge.NONE;
  }
  if (summary.missedCount > 0) {
    return DailyCalendarBadge.HAS_MISSED;
  }
  if (summary.takenCount >= summary.totalCount) {
    return DailyCalendarBadge.ALL_TAKEN;
  }
  return DailyCalendarBadge.PARTIAL;
}

/** 월간 캘린더 캐시에서 특정 날짜의 달성 건수·달성률·배지를 즉시 갱신한다. */
export function applyOptimisticMonthlyCalendar(
  prev: MonthlyCalendarResponse | undefined,
  dateKey: string,
  summary: IntakeSummary | undefined,
): MonthlyCalendarResponse | undefined {
  if (!prev || !summary) {
    return prev;
  }

  const adherenceRate =
    summary.totalCount > 0 ? Math.round((summary.takenCount / summary.totalCount) * 1000) / 10 : 0;
  const nextEntry: CalendarDaySummary = {
    date: dateKey,
    totalCount: summary.totalCount,
    takenCount: summary.takenCount,
    missedCount: summary.missedCount,
    skippedCount: summary.skippedCount,
    adherenceRate,
    dailyBadge: resolveDailyCalendarBadge(summary),
  };

  const exists = prev.days.some((item) => item.date === dateKey);
  const nextDays = exists
    ? prev.days.map((item) => (item.date === dateKey ? nextEntry : item))
    : [...prev.days, nextEntry];

  return {
    ...prev,
    days: nextDays,
  };
}

/** 인앱 알림 목록·미읽음 요약 캐시에 단건 또는 전체 읽음 처리를 낙관적으로 적용한다. */
export function applyOptimisticNotificationList(
  prev: InAppNotificationListResponse | undefined,
  target: number | 'ALL',
  options?: { unreadOnly?: boolean; nowIso?: string },
): InAppNotificationListResponse | undefined {
  if (!prev) {
    return prev;
  }
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const unreadOnly = options?.unreadOnly ?? false;

  if (target === 'ALL') {
    const nextContent = unreadOnly
      ? []
      : prev.notifications.content.map((item) =>
          item.read ? item : { ...item, read: true, readAt: nowIso },
        );
    return {
      unreadCount: 0,
      notifications: {
        ...prev.notifications,
        content: nextContent,
        totalElements: unreadOnly ? 0 : prev.notifications.totalElements,
        hasNext: unreadOnly ? false : prev.notifications.hasNext,
      },
    };
  }

  const targetItem = prev.notifications.content.find((item) => item.notificationId === target);
  const wasUnreadInList = targetItem ? !targetItem.read : true;
  const nextUnreadCount = wasUnreadInList ? Math.max(0, prev.unreadCount - 1) : prev.unreadCount;

  const nextContent = unreadOnly
    ? prev.notifications.content.filter((item) => item.notificationId !== target)
    : prev.notifications.content.map((item) =>
        item.notificationId === target ? { ...item, read: true, readAt: nowIso } : item,
      );

  const removedFromList =
    unreadOnly && nextContent.length < prev.notifications.content.length;

  return {
    unreadCount: nextUnreadCount,
    notifications: {
      ...prev.notifications,
      content: nextContent,
      totalElements: removedFromList
        ? Math.max(0, prev.notifications.totalElements - 1)
        : prev.notifications.totalElements,
    },
  };
}
