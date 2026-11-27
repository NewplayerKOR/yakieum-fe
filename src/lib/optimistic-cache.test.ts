import { describe, expect, it } from 'vitest';
import type { FamilyTodayDashboardResponse } from '@/services/dashboard.service';
import type { IntakeChecklistResponse } from '@/services/intake.service';
import type { Medication } from '@/services/medication.service';
import type { InAppNotificationListResponse } from '@/services/notification.service';
import type { MonthlyCalendarResponse } from '@/services/statistics.service';
import { DailyCalendarBadge, DosageUnit, IntakeStatus, RelationshipType } from '@/types/enums';
import {
  applyOptimisticDashboardToday,
  applyOptimisticIntakeLogs,
  applyOptimisticMedicationStock,
  applyOptimisticMonthlyCalendar,
  applyOptimisticNotificationList,
  computeIntakeStockDeltas,
  invertStockDeltas,
  keepSameProfilePreviousData,
  restoreOptimisticIntakeItems,
} from './optimistic-cache';

const BASE_CHECKLIST: IntakeChecklistResponse = {
  profileId: 12,
  profileName: '어머니',
  date: '2026-11-27',
  summary: {
    totalCount: 2,
    takenCount: 0,
    pendingCount: 2,
    snoozedCount: 0,
    skippedCount: 0,
    missedCount: 0,
  },
  logs: [
    {
      logId: 101,
      scheduleId: 1,
      medicationId: 201,
      medicationDisplayName: '혈압약',
      medicationGroupName: null,
      dosageAmount: 1,
      dosageUnit: DosageUnit.TABLET,
      timeSlot: 'MORNING',
      mealTiming: 'AFTER_MEAL',
      scheduledDateTime: '2026-11-27T08:00:00+09:00',
      status: IntakeStatus.PENDING,
      actualTakenAt: null,
      checkedByUserName: null,
      snoozeCount: 0,
      nextSnoozeAt: null,
      note: null,
    },
    {
      logId: 102,
      scheduleId: 2,
      medicationId: 202,
      medicationDisplayName: '비타민D',
      medicationGroupName: null,
      dosageAmount: 2,
      dosageUnit: DosageUnit.CAPSULE,
      timeSlot: 'MORNING',
      mealTiming: 'AFTER_MEAL',
      scheduledDateTime: '2026-11-27T08:00:00+09:00',
      status: IntakeStatus.PENDING,
      actualTakenAt: null,
      checkedByUserName: null,
      snoozeCount: 0,
      nextSnoozeAt: null,
      note: null,
    },
  ],
};

describe('optimistic-cache 낙관적 캐시 갱신 헬퍼', () => {
  it('keepSameProfilePreviousData는 동일 profileId 전환에서만 이전 데이터를 유지하고 타 프로필 전환 시 undefined를 반환한다', () => {
    const fn = keepSameProfilePreviousData<string>(12);
    expect(fn('prev-data', { queryKey: ['intake-logs', 12, '2026-11-26'] })).toBe('prev-data');
    expect(fn('prev-data', { queryKey: ['intake-logs', 99, '2026-11-26'] })).toBeUndefined();
  });

  it('복약 체크 시 체크리스트·가족 대시보드·약물 잔여 수량·월간 캘린더 배지를 즉시 갱신한다', () => {
    const deltas = computeIntakeStockDeltas(BASE_CHECKLIST.logs, [101, 102], 'TAKEN');
    expect(deltas.get(201)).toBe(-1);
    expect(deltas.get(202)).toBe(-2);

    const updatedChecklist = applyOptimisticIntakeLogs(
      BASE_CHECKLIST,
      [101, 102],
      'TAKEN',
      '홍길동',
      '2026-11-27T08:05:00+09:00',
    );
    expect(updatedChecklist?.summary.takenCount).toBe(2);
    expect(updatedChecklist?.summary.pendingCount).toBe(0);
    expect(updatedChecklist?.logs[0].checkedByUserName).toBe('홍길동');

    const meds: Medication[] = [
      {
        medicationId: 201,
        profileId: 12,
        displayName: '혈압약',
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: 30,
        remainingQuantity: 10,
        lowStockWarning: false,
        prn: false,
        minIntervalHours: null,
        maxDailyDoses: null,
        groupName: null,
        instructionsMemo: null,
        active: true,
        drugInfo: null,
        warnings: [],
      },
      {
        medicationId: 202,
        profileId: 12,
        displayName: '비타민D',
        dosageAmount: 2,
        dosageUnit: DosageUnit.CAPSULE,
        totalQuantity: 30,
        remainingQuantity: 1,
        lowStockWarning: true,
        prn: false,
        minIntervalHours: null,
        maxDailyDoses: null,
        groupName: null,
        instructionsMemo: null,
        active: true,
        drugInfo: null,
        warnings: [],
      },
    ];
    const updatedMeds = applyOptimisticMedicationStock(meds, deltas);
    expect(updatedMeds?.[0].remainingQuantity).toBe(9);
    expect(updatedMeds?.[1].remainingQuantity).toBe(0);

    const dashboard: FamilyTodayDashboardResponse = {
      date: '2026-11-27',
      totalProfiles: 1,
      totalPendingCount: 2,
      totalMissedCount: 0,
      unreadNotificationCount: 1,
      profiles: [
        {
          profileId: 12,
          profileName: '어머니',
          relationship: RelationshipType.PARENT,
          accessRole: 'OWNER',
          totalCount: 2,
          takenCount: 0,
          pendingCount: 2,
          snoozedCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 0,
          nextPendingTime: '2026-11-27T08:00:00+09:00',
          lowStockMedicationCount: 0,
        },
      ],
    };
    const updatedDashboard = applyOptimisticDashboardToday(dashboard, 12, updatedChecklist);
    expect(updatedDashboard?.totalPendingCount).toBe(0);
    expect(updatedDashboard?.profiles[0].adherenceRate).toBe(100);
    expect(updatedDashboard?.profiles[0].nextPendingTime).toBeNull();

    const calendar: MonthlyCalendarResponse = {
      profileId: 12,
      year: 2026,
      month: 11,
      days: [
        {
          date: '2026-11-27',
          totalCount: 2,
          takenCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 0,
          dailyBadge: DailyCalendarBadge.PARTIAL,
        },
      ],
    };
    const updatedCalendar = applyOptimisticMonthlyCalendar(
      calendar,
      '2026-11-27',
      updatedChecklist?.summary,
    );
    expect(updatedCalendar?.days[0].dailyBadge).toBe(DailyCalendarBadge.ALL_TAKEN);
    expect(updatedCalendar?.days[0].takenCount).toBe(2);
  });

  it('알림 단건·전체 읽음 낙관적 갱신이 read 상태와 unreadCount를 정확히 조정한다', () => {
    const list: InAppNotificationListResponse = {
      unreadCount: 2,
      notifications: {
        content: [
          {
            notificationId: 1,
            profileId: 12,
            notificationType: 'INTAKE_REMINDER',
            title: '알림 1',
            body: '본문 1',
            url: null,
            payload: null,
            read: false,
            readAt: null,
            createdAt: '2026-11-27T08:00:00+09:00',
          },
          {
            notificationId: 2,
            profileId: 12,
            notificationType: 'LOW_STOCK_ALERT',
            title: '알림 2',
            body: '본문 2',
            url: null,
            payload: null,
            read: false,
            readAt: null,
            createdAt: '2026-11-27T09:00:00+09:00',
          },
        ],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 1,
        hasNext: false,
      },
    };

    const single = applyOptimisticNotificationList(list, 1, { unreadOnly: false });
    expect(single?.unreadCount).toBe(1);
    expect(single?.notifications.content[0].read).toBe(true);
    expect(single?.notifications.content[1].read).toBe(false);

    const all = applyOptimisticNotificationList(list, 'ALL', { unreadOnly: false });
    expect(all?.unreadCount).toBe(0);
    expect(all?.notifications.content.every((item) => item.read)).toBe(true);
  });

  it('restoreOptimisticIntakeItems와 invertStockDeltas는 실패한 logId만 정밀 원복하고 타 logId 상태를 보존한다', () => {
    const afterFirst = applyOptimisticIntakeLogs(
      BASE_CHECKLIST,
      [101],
      'TAKEN',
      '홍길동',
      '2026-11-27T08:05:00+09:00',
    )!;
    const afterBoth = applyOptimisticIntakeLogs(
      afterFirst,
      [102],
      'TAKEN',
      '홍길동',
      '2026-11-27T08:05:01+09:00',
    )!;
    expect(afterBoth.summary.takenCount).toBe(2);

    // 101만 500 실패 → 101만 PENDING으로 원복하고 102는 TAKEN 유지
    const prev101 = new Map([[101, BASE_CHECKLIST.logs[0]]]);
    const restored = restoreOptimisticIntakeItems(afterBoth, prev101)!;
    expect(restored.logs.find((l) => l.logId === 101)?.status).toBe(IntakeStatus.PENDING);
    expect(restored.logs.find((l) => l.logId === 102)?.status).toBe(IntakeStatus.TAKEN);
    expect(restored.summary.takenCount).toBe(1);
    expect(restored.summary.pendingCount).toBe(1);

    // 잔여 수량 역연산 검증: 101(-1)과 102(-2) 모두 차감 후 101만 역연산(+1)
    const deltas101 = computeIntakeStockDeltas(BASE_CHECKLIST.logs, [101], 'TAKEN');
    const deltas102 = computeIntakeStockDeltas(BASE_CHECKLIST.logs, [102], 'TAKEN');
    const inverted101 = invertStockDeltas(deltas101);
    expect(inverted101.get(201)).toBe(1);

    const meds: Medication[] = [
      {
        medicationId: 201,
        profileId: 12,
        displayName: '혈압약',
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: 30,
        remainingQuantity: 10,
        lowStockWarning: false,
        prn: false,
        minIntervalHours: null,
        maxDailyDoses: null,
        groupName: null,
        instructionsMemo: null,
        active: true,
        drugInfo: null,
        warnings: [],
      },
      {
        medicationId: 202,
        profileId: 12,
        displayName: '비타민D',
        dosageAmount: 2,
        dosageUnit: DosageUnit.CAPSULE,
        totalQuantity: 30,
        remainingQuantity: 10,
        lowStockWarning: false,
        prn: false,
        minIntervalHours: null,
        maxDailyDoses: null,
        groupName: null,
        instructionsMemo: null,
        active: true,
        drugInfo: null,
        warnings: [],
      },
    ];
    const afterBothMeds = applyOptimisticMedicationStock(
      applyOptimisticMedicationStock(meds, deltas101),
      deltas102,
    );
    const restoredMeds = applyOptimisticMedicationStock(afterBothMeds, inverted101);
    expect(restoredMeds?.[0].remainingQuantity).toBe(10);
    expect(restoredMeds?.[1].remainingQuantity).toBe(8);
  });
});
