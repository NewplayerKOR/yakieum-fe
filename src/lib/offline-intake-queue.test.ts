import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFLINE_INTAKE_QUEUE_KEY,
  applyOptimisticIntakeQueue,
  clearOfflineIntakeQueue,
  enqueueOfflineIntakeStatus,
  enqueueOfflineIntakeStatusBatch,
  getQueuedIntakeItemsForProfile,
  readOfflineIntakeQueue,
  syncOfflineIntakeQueue,
} from '@/lib/offline-intake-queue';
import { LEGACY_STORAGE_KEYS } from '@/lib/storage-migration';
import * as intakeService from '@/services/intake.service';
import type { IntakeChecklistResponse } from '@/services/intake.service';
import { ApiError, ErrorCode, TransientErrorCode } from '@/types/error-codes';

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('offline-intake-queue', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-16T08:00:00.000Z'));
    clearOfflineIntakeQueue();
    localStorage.clear();
    setNavigatorOnline(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    setNavigatorOnline(true);
  });

  it('동일 (userId, profileId, logId)에 여러 오프라인 변경이 발생하면 마지막 1건으로 병합(Coalescing)한다', () => {
    enqueueOfflineIntakeStatus({
      userId: 1,
      profileId: 12,
      logId: 501,
      status: 'TAKEN',
    });

    vi.setSystemTime(new Date('2026-11-16T08:02:00.000Z'));
    enqueueOfflineIntakeStatus({
      userId: 1,
      profileId: 12,
      logId: 501,
      status: 'SKIPPED',
    });

    vi.setSystemTime(new Date('2026-11-16T08:05:00.000Z'));
    enqueueOfflineIntakeStatus({
      userId: 1,
      profileId: 12,
      logId: 502,
      status: 'TAKEN',
    });

    const raw = localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY);
    expect(raw).not.toBeNull();
    const queue = readOfflineIntakeQueue();
    expect(queue).toHaveLength(2);
    expect(queue[0]).toEqual({
      userId: 1,
      profileId: 12,
      logId: 501,
      status: 'SKIPPED',
      actualTakenAt: null,
      note: null,
      queuedAt: '2026-11-16T08:02:00.000Z',
    });
    expect(queue[1]).toEqual({
      userId: 1,
      profileId: 12,
      logId: 502,
      status: 'TAKEN',
      actualTakenAt: '2026-11-16T08:05:00.000Z',
      note: null,
      queuedAt: '2026-11-16T08:05:00.000Z',
    });
  });

  it('사용자 ID 단위로 큐를 엄격하게 격리하고 clearOfflineIntakeQueue로 정리한다', () => {
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 10, logId: 100, status: 'TAKEN' });
    enqueueOfflineIntakeStatus({ userId: 2, profileId: 10, logId: 101, status: 'SKIPPED' });

    const queue = readOfflineIntakeQueue();
    expect(getQueuedIntakeItemsForProfile(queue, 1, 10)).toHaveLength(1);
    expect(getQueuedIntakeItemsForProfile(queue, 1, 10)[0]?.logId).toBe(100);
    expect(getQueuedIntakeItemsForProfile(queue, 2, 10)).toHaveLength(1);
    expect(getQueuedIntakeItemsForProfile(queue, 2, 10)[0]?.logId).toBe(101);
    expect(getQueuedIntakeItemsForProfile(queue, undefined, 10)).toHaveLength(0);

    clearOfflineIntakeQueue(1);
    expect(readOfflineIntakeQueue().map((item) => item.userId)).toEqual([2]);

    clearOfflineIntakeQueue();
    expect(localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY)).toBeNull();
    expect(readOfflineIntakeQueue()).toHaveLength(0);
  });

  it('queuedAt 오름차순으로 순차 동기화하고 200 OK 및 400 INTAKE_INVALID_STATUS_TRANSITION을 모두 Dequeue + 무효화 처리한다', async () => {
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 12, logId: 201, status: 'TAKEN' });
    vi.setSystemTime(new Date('2026-11-16T08:01:00.000Z'));
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 12, logId: 202, status: 'TAKEN' });

    const callOrder: number[] = [];
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockImplementation(async (_profileId, logId) => {
        callOrder.push(logId);
        if (logId === 201) {
          throw new ApiError({
            status: 400,
            code: ErrorCode.INTAKE_INVALID_STATUS_TRANSITION,
            message: '이미 동일한 상태입니다.',
          });
        }
        return {
          logId,
          previousStatus: 'PENDING',
          currentStatus: 'TAKEN',
          actualTakenAt: '2026-11-16T08:01:00.000Z',
          checkedByUserId: 1,
          checkedByUserName: '홍길동',
          medicationRemainingQuantity: 9,
          lowStockWarning: false,
        };
      });

    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    const result = await syncOfflineIntakeQueue({ userId: 1, queryClient });

    expect(callOrder).toEqual([201, 202]);
    expect(updateSpy).toHaveBeenNthCalledWith(1, 12, 201, {
      status: 'TAKEN',
      actualTakenAt: '2026-11-16T08:00:00.000Z',
    });
    expect(updateSpy).toHaveBeenNthCalledWith(2, 12, 202, {
      status: 'TAKEN',
      actualTakenAt: '2026-11-16T08:01:00.000Z',
    });
    expect(result).toEqual({
      processedCount: 2,
      syncedCount: 2,
      remainingCount: 0,
      stoppedByTransientError: false,
    });
    expect(readOfflineIntakeQueue()).toHaveLength(0);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
  });

  it('순차 재전송 중 503/네트워크 오류가 발생하면 해당 항목부터 큐에 보존하고 중단한다', async () => {
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 12, logId: 301, status: 'TAKEN' });
    vi.setSystemTime(new Date('2026-11-16T08:01:00.000Z'));
    enqueueOfflineIntakeStatus({ userId: 1, profileId: 12, logId: 302, status: 'SKIPPED' });

    vi.spyOn(intakeService, 'updateIntakeStatus')
      .mockResolvedValueOnce({
        logId: 301,
        previousStatus: 'PENDING',
        currentStatus: 'TAKEN',
        actualTakenAt: '2026-11-16T08:00:00.000Z',
        checkedByUserId: 1,
        checkedByUserName: '홍길동',
        medicationRemainingQuantity: 10,
        lowStockWarning: false,
      })
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_ERROR,
          message: 'Network Error',
        }),
      );

    const result = await syncOfflineIntakeQueue({ userId: 1 });

    expect(result).toEqual({
      processedCount: 1,
      syncedCount: 1,
      remainingCount: 1,
      stoppedByTransientError: true,
    });
    const remaining = readOfflineIntakeQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.logId).toBe(302);
  });

  it('applyOptimisticIntakeQueue가 체크리스트 상태와 상단 요약을 낙관적으로 재계산한다', () => {
    const serverData: IntakeChecklistResponse = {
      profileId: 12,
      profileName: '본인',
      date: '2026-11-16',
      summary: {
        totalCount: 3,
        takenCount: 1,
        pendingCount: 1,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 1,
      },
      logs: [
        {
          logId: 1,
          scheduleId: 1,
          medicationId: 10,
          medicationDisplayName: '아침약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-16T08:00:00+09:00',
          status: 'TAKEN',
          actualTakenAt: '2026-11-16T08:05:00+09:00',
          checkedByUserName: '홍길동',
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 2,
          scheduleId: 2,
          medicationId: 11,
          medicationDisplayName: '점심약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'LUNCH',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-16T12:00:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 3,
          scheduleId: 3,
          medicationId: 12,
          medicationDisplayName: '저녁약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'DINNER',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-16T18:00:00+09:00',
          status: 'MISSED',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    };

    const queued = [
      {
        userId: 1,
        profileId: 12,
        logId: 2,
        status: 'TAKEN' as const,
        actualTakenAt: '2026-11-16T12:05:00.000Z',
        note: null,
        queuedAt: '2026-11-16T12:05:00.000Z',
      },
      {
        userId: 1,
        profileId: 12,
        logId: 3,
        status: 'SKIPPED' as const,
        actualTakenAt: null,
        note: null,
        queuedAt: '2026-11-16T12:06:00.000Z',
      },
    ];

    const optimistic = applyOptimisticIntakeQueue(serverData, queued);

    expect(optimistic.summary).toEqual({
      totalCount: 3,
      takenCount: 2,
      pendingCount: 0,
      snoozedCount: 0,
      skippedCount: 1,
      missedCount: 0,
    });
    expect(Array.from(optimistic.queuedLogIds)).toEqual([2, 3]);
    expect(optimistic.logs[1]?.status).toBe('TAKEN');
    expect(optimistic.logs[1]?.actualTakenAt).toBe('2026-11-16T12:05:00.000Z');
    expect(optimistic.logs[2]?.status).toBe('SKIPPED');
  });

  it('enqueueOfflineIntakeStatusBatch는 동일 actualTakenAt으로 일괄 Coalescing 적재하고 온라인 복구 시 batch-status로 재전송한다', async () => {
    const queuedItems = enqueueOfflineIntakeStatusBatch({
      userId: 1,
      profileId: 12,
      logIds: [701, 702, 701, 703],
      status: 'TAKEN',
    });

    expect(queuedItems).toHaveLength(3);
    expect(queuedItems.map((item) => item.logId)).toEqual([701, 702, 703]);
    expect(new Set(queuedItems.map((item) => item.actualTakenAt)).size).toBe(1);

    const batchSpy = vi.spyOn(intakeService, 'batchUpdateIntakeStatus').mockResolvedValueOnce({
      targetStatus: 'TAKEN',
      updatedCount: 2,
      skippedCount: 1,
      items: [
        {
          logId: 701,
          previousStatus: 'PENDING',
          currentStatus: 'TAKEN',
          alreadyUpdated: false,
          medicationRemainingQuantity: 10,
          lowStockWarning: false,
        },
        {
          logId: 702,
          previousStatus: 'TAKEN',
          currentStatus: 'TAKEN',
          alreadyUpdated: true,
          medicationRemainingQuantity: 5,
          lowStockWarning: false,
        },
        {
          logId: 703,
          previousStatus: 'MISSED',
          currentStatus: 'TAKEN',
          alreadyUpdated: false,
          medicationRemainingQuantity: 3,
          lowStockWarning: true,
        },
      ],
    });

    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    const result = await syncOfflineIntakeQueue({ userId: 1, queryClient });

    expect(batchSpy).toHaveBeenCalledWith(12, {
      logIds: [701, 702, 703],
      status: 'TAKEN',
      actualTakenAt: '2026-11-16T08:00:00.000Z',
    });
    expect(result).toEqual({
      processedCount: 3,
      syncedCount: 3,
      remainingCount: 0,
      stoppedByTransientError: false,
    });
    expect(readOfflineIntakeQueue()).toHaveLength(0);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
  });

  it('구 phill-log-offline-intake-queue 키의 임시 복약 기록을 yakieum-offline-intake-queue로 1회 이관하고 구 키를 정리한다', () => {
    expect(OFFLINE_INTAKE_QUEUE_KEY).toBe('yakieum-offline-intake-queue');
    localStorage.setItem(
      LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE,
      JSON.stringify([
        {
          userId: 1,
          profileId: 12,
          logId: 801,
          status: 'TAKEN',
          actualTakenAt: '2026-11-16T08:00:00.000Z',
          note: null,
          queuedAt: '2026-11-16T08:00:00.000Z',
        },
      ]),
    );

    const queue = readOfflineIntakeQueue();

    expect(queue).toHaveLength(1);
    expect(queue[0]?.logId).toBe(801);
    expect(localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY)).toContain('801');
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE)).toBeNull();
  });
});
