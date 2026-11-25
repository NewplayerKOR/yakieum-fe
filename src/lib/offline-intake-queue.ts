import type { QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { isExplicitAuthError, isTransientNetworkOrServerError } from '@/lib/api-client';
import { isNetworkOnline } from '@/lib/offline-write-guard';
import {
  LEGACY_STORAGE_KEYS,
  STORAGE_KEYS,
  migrateLegacyStorageKey,
  removeLegacyStorageKey,
} from '@/lib/storage-migration';
import * as intakeService from '@/services/intake.service';
import type {
  BatchUpdateIntakeStatusRequest,
  BatchUpdateIntakeStatusResponse,
  IntakeChecklistResponse,
  IntakeLogItem,
  IntakeSummary,
  UpdateIntakeStatusRequest,
  UpdateIntakeStatusResponse,
} from '@/services/intake.service';
import { MAX_BATCH_INTAKE_LOG_IDS } from '@/services/intake.service';
import { ApiError, ErrorCode } from '@/types/error-codes';

export const OFFLINE_INTAKE_QUEUE_KEY = STORAGE_KEYS.OFFLINE_INTAKE_QUEUE;
export const OFFLINE_QUEUED_BADGE_TEXT = '오프라인 임시 저장됨 · 연결 복구 시 자동 반영';

export type QueuedIntakeTargetStatus = 'TAKEN' | 'SKIPPED' | 'PENDING';

/**
 * QueueUserScope 구분:
 * - number: 로그인된 실제 사용자 ID
 * - null: AuthProvider 없는 단독 컴포넌트 단위 테스트 컨텍스트
 * - undefined: AuthProvider 내 비인증/로그아웃 상태 (큐 읽기·쓰기·동기화 비활성)
 */
export type QueueUserScope = number | null | undefined;

export interface QueuedIntakeStatusItem {
  userId: number | null;
  profileId: number;
  logId: number;
  status: QueuedIntakeTargetStatus;
  actualTakenAt: string | null;
  note: string | null;
  queuedAt: string;
}

export interface EnqueueOfflineIntakeInput {
  userId: number | null;
  profileId: number;
  logId: number;
  status: QueuedIntakeTargetStatus;
  actualTakenAt?: string | null;
  note?: string | null;
}

export interface EnqueueOfflineIntakeBatchInput {
  userId: number | null;
  profileId: number;
  logIds: readonly number[];
  status: QueuedIntakeTargetStatus;
  actualTakenAt?: string | null;
  note?: string | null;
}

export interface SyncOfflineIntakeQueueResult {
  processedCount: number;
  syncedCount: number;
  remainingCount: number;
  stoppedByTransientError: boolean;
}

export type ExecuteIntakeStatusResult =
  | { kind: 'synced'; result: UpdateIntakeStatusResponse }
  | { kind: 'queued'; queuedItem: QueuedIntakeStatusItem };

export type ExecuteBatchIntakeStatusResult =
  | { kind: 'synced'; result: BatchUpdateIntakeStatusResponse }
  | { kind: 'queued'; queuedItems: QueuedIntakeStatusItem[] };

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedQueue: QueuedIntakeStatusItem[] = [];
let inFlightSyncPromise: Promise<SyncOfflineIntakeQueueResult> | null = null;

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function isValidQueuedIntakeItem(value: unknown): value is QueuedIntakeStatusItem {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const validUserId =
    candidate.userId === null ||
    (typeof candidate.userId === 'number' && Number.isInteger(candidate.userId));
  const validProfileId =
    typeof candidate.profileId === 'number' && Number.isInteger(candidate.profileId);
  const validLogId = typeof candidate.logId === 'number' && Number.isInteger(candidate.logId);
  const validStatus =
    candidate.status === 'TAKEN' ||
    candidate.status === 'SKIPPED' ||
    candidate.status === 'PENDING';
  const validActualTakenAt =
    candidate.actualTakenAt === null || typeof candidate.actualTakenAt === 'string';
  const validNote = candidate.note === null || typeof candidate.note === 'string';
  const validQueuedAt = typeof candidate.queuedAt === 'string' && candidate.queuedAt.length > 0;

  return (
    validUserId &&
    validProfileId &&
    validLogId &&
    validStatus &&
    validActualTakenAt &&
    validNote &&
    validQueuedAt
  );
}

/** localStorage에서 오프라인 복약 큐 전체를 안전하게 읽는다 (동일 상태 시 참조 유지) */
export function readOfflineIntakeQueue(): QueuedIntakeStatusItem[] {
  try {
    migrateLegacyStorageKey(LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE, OFFLINE_INTAKE_QUEUE_KEY);
    const raw = localStorage.getItem(OFFLINE_INTAKE_QUEUE_KEY);
    if (raw === cachedRaw) {
      return cachedQueue;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedQueue = [];
      return cachedQueue;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedQueue = [];
      return cachedQueue;
    }
    cachedQueue = parsed.filter(isValidQueuedIntakeItem);
    return cachedQueue;
  } catch {
    cachedRaw = null;
    cachedQueue = [];
    return cachedQueue;
  }
}

function writeOfflineIntakeQueue(items: QueuedIntakeStatusItem[]): void {
  const sorted = items.toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  try {
    if (sorted.length === 0) {
      localStorage.removeItem(OFFLINE_INTAKE_QUEUE_KEY);
      cachedRaw = null;
      cachedQueue = [];
    } else {
      const serialized = JSON.stringify(sorted);
      localStorage.setItem(OFFLINE_INTAKE_QUEUE_KEY, serialized);
      cachedRaw = serialized;
      cachedQueue = sorted;
    }
  } catch {
    // 스토리지 제한 환경에서는 메모리 캐시 상태만 갱신하고 UI 동작 유지
    cachedQueue = sorted;
  }
  notifyListeners();
}

/** useSyncExternalStore 구독 함수 */
export function subscribeOfflineIntakeQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 사용자·프로필 범위의 큐 항목만 추출한다 */
export function getQueuedIntakeItemsForProfile(
  queue: readonly QueuedIntakeStatusItem[],
  userId: QueueUserScope,
  profileId: number,
): QueuedIntakeStatusItem[] {
  if (userId === undefined) {
    return [];
  }
  return queue.filter((item) => item.userId === userId && item.profileId === profileId);
}

/**
 * 동일 (userId, profileId, logId) 항목은 마지막 상태 1건으로 병합(Coalescing)해 저장한다.
 * TAKEN 기록 시 사용자가 누른 시점의 ISO-8601 actualTakenAt을 함께 보존한다.
 */
export function enqueueOfflineIntakeStatus(
  input: EnqueueOfflineIntakeInput,
): QueuedIntakeStatusItem {
  const now = new Date().toISOString();
  const nextItem: QueuedIntakeStatusItem = {
    userId: input.userId,
    profileId: input.profileId,
    logId: input.logId,
    status: input.status,
    actualTakenAt: input.status === 'TAKEN' ? (input.actualTakenAt ?? now) : null,
    note: input.note ?? null,
    queuedAt: now,
  };

  const current = readOfflineIntakeQueue();
  const remaining = current.filter(
    (item) =>
      !(
        item.userId === nextItem.userId &&
        item.profileId === nextItem.profileId &&
        item.logId === nextItem.logId
      ),
  );
  writeOfflineIntakeQueue([...remaining, nextItem]);
  return nextItem;
}

/**
 * 다건 복약 기록을 동일한 actualTakenAt·queuedAt으로 일괄 Coalescing 적재한다.
 */
export function enqueueOfflineIntakeStatusBatch(
  input: EnqueueOfflineIntakeBatchInput,
): QueuedIntakeStatusItem[] {
  const seen = new Set<number>();
  const uniqueLogIds: number[] = [];
  for (const id of input.logIds) {
    if (Number.isInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      uniqueLogIds.push(id);
    }
  }
  if (uniqueLogIds.length === 0) {
    return [];
  }

  const now = new Date().toISOString();
  const resolvedActualTakenAt =
    input.status === 'TAKEN' ? (input.actualTakenAt ?? now) : null;
  const resolvedNote = input.note ?? null;
  const nextItems: QueuedIntakeStatusItem[] = uniqueLogIds.map((logId) => ({
    userId: input.userId,
    profileId: input.profileId,
    logId,
    status: input.status,
    actualTakenAt: resolvedActualTakenAt,
    note: resolvedNote,
    queuedAt: now,
  }));

  const current = readOfflineIntakeQueue();
  const remaining = current.filter(
    (item) =>
      !(
        item.userId === input.userId &&
        item.profileId === input.profileId &&
        seen.has(item.logId)
      ),
  );
  writeOfflineIntakeQueue([...remaining, ...nextItems]);
  return nextItems;
}

function dequeueExactQueueItems(targets: readonly QueuedIntakeStatusItem[]): void {
  if (targets.length === 0) {
    return;
  }
  const current = readOfflineIntakeQueue();
  const next = current.filter(
    (item) =>
      !targets.some(
        (target) =>
          item.userId === target.userId &&
          item.profileId === target.profileId &&
          item.logId === target.logId &&
          item.queuedAt === target.queuedAt,
      ),
  );
  if (next.length !== current.length) {
    writeOfflineIntakeQueue(next);
  }
}

function dequeueExactQueueItem(target: QueuedIntakeStatusItem): void {
  dequeueExactQueueItems([target]);
}

/** 로그아웃·세션 만료 또는 계정 전환 시 오프라인 복약 큐를 비운다 */
export function clearOfflineIntakeQueue(userId?: number | null): void {
  if (userId === undefined) {
    try {
      localStorage.removeItem(OFFLINE_INTAKE_QUEUE_KEY);
    } catch {
      // 스토리지 오류 무시
    }
    removeLegacyStorageKey(LEGACY_STORAGE_KEYS.OFFLINE_INTAKE_QUEUE);
    cachedRaw = null;
    cachedQueue = [];
    notifyListeners();
    return;
  }

  const current = readOfflineIntakeQueue();
  const next = current.filter((item) => item.userId !== userId);
  if (next.length !== current.length) {
    writeOfflineIntakeQueue(next);
  }
}

/** Auth context와 테스트 환경에 맞는 큐 스코프 사용자 ID를 결정한다 */
export function resolveQueueUserScope(
  auth: { user: { userId: number } | null } | null,
): QueueUserScope {
  if (auth === null) {
    return null;
  }
  return auth.user?.userId ?? undefined;
}

/**
 * 온라인이면 즉시 PATCH를 호출하고, 오프라인이거나 일시적 네트워크/서버 장애가 나면
 * 오프라인 큐에 임시 저장한다.
 */
export async function executeOrQueueIntakeStatus({
  userId,
  profileId,
  logId,
  payload,
}: {
  userId: QueueUserScope;
  profileId: number;
  logId: number;
  payload: UpdateIntakeStatusRequest;
}): Promise<ExecuteIntakeStatusResult> {
  const tappedAt = new Date().toISOString();

  if (userId !== undefined && !isNetworkOnline()) {
    const queuedItem = enqueueOfflineIntakeStatus({
      userId,
      profileId,
      logId,
      status: payload.status,
      actualTakenAt:
        payload.status === 'TAKEN' ? (payload.actualTakenAt ?? tappedAt) : null,
      note: payload.note ?? null,
    });
    return { kind: 'queued', queuedItem };
  }

  try {
    const result = await intakeService.updateIntakeStatus(profileId, logId, payload);
    return { kind: 'synced', result };
  } catch (error) {
    if (userId !== undefined && isTransientNetworkOrServerError(error)) {
      const queuedItem = enqueueOfflineIntakeStatus({
        userId,
        profileId,
        logId,
        status: payload.status,
        actualTakenAt:
          payload.status === 'TAKEN' ? (payload.actualTakenAt ?? tappedAt) : null,
        note: payload.note ?? null,
      });
      return { kind: 'queued', queuedItem };
    }
    throw error;
  }
}

/**
 * 온라인이면 다건 일괄 PATCH를 호출하고, 오프라인이거나 일시적 네트워크/서버 장애가 나면
 * 대상 logIds를 동일한 actualTakenAt으로 오프라인 큐에 일괄 적재한다.
 */
export async function executeOrQueueBatchIntakeStatus({
  userId,
  profileId,
  payload,
}: {
  userId: QueueUserScope;
  profileId: number;
  payload: BatchUpdateIntakeStatusRequest;
}): Promise<ExecuteBatchIntakeStatusResult> {
  const tappedAt = new Date().toISOString();

  if (userId !== undefined && !isNetworkOnline()) {
    const queuedItems = enqueueOfflineIntakeStatusBatch({
      userId,
      profileId,
      logIds: payload.logIds,
      status: payload.status,
      actualTakenAt:
        payload.status === 'TAKEN' ? (payload.actualTakenAt ?? tappedAt) : null,
      note: payload.note ?? null,
    });
    return { kind: 'queued', queuedItems };
  }

  try {
    const result = await intakeService.batchUpdateIntakeStatus(profileId, payload);
    return { kind: 'synced', result };
  } catch (error) {
    if (userId !== undefined && isTransientNetworkOrServerError(error)) {
      const queuedItems = enqueueOfflineIntakeStatusBatch({
        userId,
        profileId,
        logIds: payload.logIds,
        status: payload.status,
        actualTakenAt:
          payload.status === 'TAKEN' ? (payload.actualTakenAt ?? tappedAt) : null,
        note: payload.note ?? null,
      });
      return { kind: 'queued', queuedItems };
    }
    throw error;
  }
}

function canBatchTogether(
  base: QueuedIntakeStatusItem,
  candidate: QueuedIntakeStatusItem,
): boolean {
  return (
    base.profileId === candidate.profileId &&
    base.status === candidate.status &&
    base.actualTakenAt === candidate.actualTakenAt &&
    base.note === candidate.note
  );
}

async function syncSingleQueuedItem(
  item: QueuedIntakeStatusItem,
): Promise<'synced' | 'dropped' | 'transient' | 'auth'> {
  const payload: UpdateIntakeStatusRequest = {
    status: item.status,
    ...(item.actualTakenAt ? { actualTakenAt: item.actualTakenAt } : {}),
    ...(item.note !== null ? { note: item.note } : {}),
  };

  try {
    await intakeService.updateIntakeStatus(item.profileId, item.logId, payload);
    dequeueExactQueueItem(item);
    return 'synced';
  } catch (error) {
    if (error instanceof ApiError && error.code === ErrorCode.INTAKE_INVALID_STATUS_TRANSITION) {
      // 이미 서버에 동일 상태가 반영된 경우 중복 재고 차감을 막기 위해 성공과 동일하게 Dequeue
      dequeueExactQueueItem(item);
      return 'synced';
    }
    if (isTransientNetworkOrServerError(error)) {
      return 'transient';
    }
    if (isExplicitAuthError(error)) {
      return 'auth';
    }
    // 복약 로그 미존재 등 비일시적 4xx 오류 항목은 큐 선두 정체를 막기 위해 제거 후 서버 상태 재조회
    dequeueExactQueueItem(item);
    return 'dropped';
  }
}

async function runSyncOfflineIntakeQueue({
  userId,
  queryClient,
}: {
  userId: QueueUserScope;
  queryClient?: QueryClient | null;
}): Promise<SyncOfflineIntakeQueueResult> {
  if (userId === undefined) {
    return {
      processedCount: 0,
      syncedCount: 0,
      remainingCount: 0,
      stoppedByTransientError: false,
    };
  }

  const scopedQueue = readOfflineIntakeQueue()
    .filter((item) => item.userId === userId)
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt));

  if (scopedQueue.length === 0) {
    return {
      processedCount: 0,
      syncedCount: 0,
      remainingCount: 0,
      stoppedByTransientError: false,
    };
  }

  if (!isNetworkOnline()) {
    return {
      processedCount: 0,
      syncedCount: 0,
      remainingCount: scopedQueue.length,
      stoppedByTransientError: true,
    };
  }

  let processedCount = 0;
  let syncedCount = 0;
  let stoppedByTransientError = false;
  const affectedProfileIds = new Set<number>();

  let index = 0;
  while (index < scopedQueue.length) {
    const head = scopedQueue[index]!;
    const batchGroup: QueuedIntakeStatusItem[] = [head];
    while (
      index + batchGroup.length < scopedQueue.length &&
      batchGroup.length < MAX_BATCH_INTAKE_LOG_IDS &&
      canBatchTogether(head, scopedQueue[index + batchGroup.length]!)
    ) {
      batchGroup.push(scopedQueue[index + batchGroup.length]!);
    }

    if (batchGroup.length >= 2) {
      const batchPayload: BatchUpdateIntakeStatusRequest = {
        logIds: batchGroup.map((item) => item.logId),
        status: head.status,
        ...(head.actualTakenAt ? { actualTakenAt: head.actualTakenAt } : {}),
        ...(head.note !== null ? { note: head.note } : {}),
      };

      try {
        await intakeService.batchUpdateIntakeStatus(head.profileId, batchPayload);
        // batch-status는 alreadyUpdated: true 항목을 포함해 200 OK로 멱등 완료하므로 묶음 전체를 Dequeue
        dequeueExactQueueItems(batchGroup);
        affectedProfileIds.add(head.profileId);
        processedCount += batchGroup.length;
        syncedCount += batchGroup.length;
        index += batchGroup.length;
        continue;
      } catch (error) {
        if (isTransientNetworkOrServerError(error)) {
          stoppedByTransientError = true;
          break;
        }
        if (isExplicitAuthError(error)) {
          break;
        }
        // 일부 logId 미존재(404) 등으로 전체 롤백된 경우 단건 재전송으로 폴백해 나머지 유효 기록을 반영
        let shouldAbortLoop = false;
        for (const item of batchGroup) {
          const singleOutcome = await syncSingleQueuedItem(item);
          if (singleOutcome === 'synced') {
            affectedProfileIds.add(item.profileId);
            processedCount += 1;
            syncedCount += 1;
          } else if (singleOutcome === 'dropped') {
            affectedProfileIds.add(item.profileId);
            processedCount += 1;
          } else if (singleOutcome === 'transient') {
            stoppedByTransientError = true;
            shouldAbortLoop = true;
            break;
          } else {
            shouldAbortLoop = true;
            break;
          }
        }
        if (shouldAbortLoop) {
          break;
        }
        index += batchGroup.length;
        continue;
      }
    }

    const singleOutcome = await syncSingleQueuedItem(head);
    if (singleOutcome === 'synced') {
      affectedProfileIds.add(head.profileId);
      processedCount += 1;
      syncedCount += 1;
      index += 1;
    } else if (singleOutcome === 'dropped') {
      affectedProfileIds.add(head.profileId);
      processedCount += 1;
      index += 1;
    } else if (singleOutcome === 'transient') {
      stoppedByTransientError = true;
      break;
    } else {
      break;
    }
  }

  if (queryClient && affectedProfileIds.size > 0) {
    const invalidations: Promise<void>[] = [];
    for (const affectedProfileId of affectedProfileIds) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['intake-logs', affectedProfileId] }),
        queryClient.invalidateQueries({ queryKey: ['medications', affectedProfileId] }),
        queryClient.invalidateQueries({ queryKey: ['statistics', affectedProfileId] }),
      );
    }
    await Promise.all(invalidations);
  }

  const remainingCount = readOfflineIntakeQueue().filter((item) => item.userId === userId).length;
  return {
    processedCount,
    syncedCount,
    remainingCount,
    stoppedByTransientError,
  };
}

/**
 * queuedAt 오름차순으로 현재 사용자 범위의 오프라인 복약 큐를 순차 재전송한다.
 * 동시 호출은 단일 진행 Promise로 직렬화한다.
 */
export function syncOfflineIntakeQueue(options: {
  userId: QueueUserScope;
  queryClient?: QueryClient | null;
}): Promise<SyncOfflineIntakeQueueResult> {
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  const promise = runSyncOfflineIntakeQueue(options).finally(() => {
    inFlightSyncPromise = null;
  });
  inFlightSyncPromise = promise;
  return promise;
}

/** 체크리스트 데이터에 오프라인 큐 상태를 낙관적으로 덧씌우고 상단 요약을 재계산한다 */
export function applyOptimisticIntakeQueue(
  data: IntakeChecklistResponse | undefined,
  queuedItems: readonly QueuedIntakeStatusItem[],
): {
  logs: IntakeLogItem[];
  summary: IntakeSummary | undefined;
  queuedLogIds: Set<number>;
} {
  if (!data) {
    return {
      logs: [],
      summary: undefined,
      queuedLogIds: new Set<number>(),
    };
  }

  if (queuedItems.length === 0) {
    return {
      logs: data.logs,
      summary: data.summary,
      queuedLogIds: new Set<number>(),
    };
  }

  const queuedByLogId = new Map<number, QueuedIntakeStatusItem>();
  for (const item of queuedItems) {
    queuedByLogId.set(item.logId, item);
  }

  const queuedLogIds = new Set<number>();
  const optimisticLogs = data.logs.map((log) => {
    const queued = queuedByLogId.get(log.logId);
    if (!queued) {
      return log;
    }
    queuedLogIds.add(log.logId);
    return {
      ...log,
      status: queued.status,
      actualTakenAt: queued.status === 'TAKEN' ? (queued.actualTakenAt ?? log.actualTakenAt) : null,
      note: queued.note !== null ? queued.note : log.note,
    };
  });

  const summary: IntakeSummary = {
    totalCount: optimisticLogs.length,
    takenCount: 0,
    pendingCount: 0,
    snoozedCount: 0,
    skippedCount: 0,
    missedCount: 0,
  };

  for (const log of optimisticLogs) {
    if (log.status === 'TAKEN') summary.takenCount += 1;
    else if (log.status === 'PENDING') summary.pendingCount += 1;
    else if (log.status === 'SNOOZED') summary.snoozedCount += 1;
    else if (log.status === 'SKIPPED') summary.skippedCount += 1;
    else if (log.status === 'MISSED') summary.missedCount += 1;
  }

  return {
    logs: optimisticLogs,
    summary,
    queuedLogIds,
  };
}

/** 네트워크 복구(online) 및 창 포커스(focus) 시 오프라인 복약 큐 자동 동기화를 수행하는 공용 훅 */
export function useOfflineIntakeAutoSync(
  userId: QueueUserScope,
  queryClient?: QueryClient | null,
): void {
  useEffect(() => {
    if (userId === undefined) {
      return;
    }

    const handleTriggerSync = () => {
      if (!isNetworkOnline()) {
        return;
      }
      const hasScopedItems = readOfflineIntakeQueue().some((item) => item.userId === userId);
      if (!hasScopedItems) {
        return;
      }
      void syncOfflineIntakeQueue({ userId, queryClient });
    };

    window.addEventListener('online', handleTriggerSync);
    window.addEventListener('focus', handleTriggerSync);
    return () => {
      window.removeEventListener('online', handleTriggerSync);
      window.removeEventListener('focus', handleTriggerSync);
    };
  }, [queryClient, userId]);
}

/** 특정 프로필의 오프라인 복약 큐 구독·수동 동기화 상태를 제공하는 공용 훅 */
export function useOfflineIntakeQueue({
  userId,
  profileId,
  queryClient,
}: {
  userId: QueueUserScope;
  profileId: number;
  queryClient?: QueryClient | null;
}) {
  const queue = useSyncExternalStore(subscribeOfflineIntakeQueue, readOfflineIntakeQueue);
  const [isSyncing, setIsSyncing] = useState(false);

  useOfflineIntakeAutoSync(userId, queryClient);

  const queuedItems = useMemo(
    () => getQueuedIntakeItemsForProfile(queue, userId, profileId),
    [profileId, queue, userId],
  );

  const syncNow = useCallback(async (): Promise<SyncOfflineIntakeQueueResult> => {
    setIsSyncing(true);
    try {
      return await syncOfflineIntakeQueue({ userId, queryClient });
    } finally {
      setIsSyncing(false);
    }
  }, [queryClient, userId]);

  return {
    queuedItems,
    isSyncing,
    syncNow,
  };
}

/** 오프라인 큐에 저장된 상태에 맞는 사용자 안내 문구를 반환한다 */
export function formatQueuedStatusFeedback(status: QueuedIntakeTargetStatus): {
  type: 'success';
  text: string;
} {
  if (status === 'TAKEN') {
    return {
      type: 'success',
      text: '오프라인 상태에서 복용 완료로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.',
    };
  }
  if (status === 'SKIPPED') {
    return {
      type: 'success',
      text: '오프라인 상태에서 건너뛰기로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.',
    };
  }
  return {
    type: 'success',
    text: '오프라인 상태에서 복용 대기로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.',
  };
}

/** 다건 일괄 오프라인 큐 적재 시 사용자 안내 문구를 반환한다 */
export function formatQueuedBatchStatusFeedback(
  count: number,
  status: QueuedIntakeTargetStatus,
): {
  type: 'success';
  text: string;
} {
  if (status === 'TAKEN') {
    return {
      type: 'success',
      text: `오프라인 상태에서 ${count}건 모두 복용 완료로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.`,
    };
  }
  if (status === 'SKIPPED') {
    return {
      type: 'success',
      text: `오프라인 상태에서 ${count}건을 건너뛰기로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.`,
    };
  }
  return {
    type: 'success',
    text: `오프라인 상태에서 ${count}건을 복용 대기로 임시 저장했습니다. 연결이 복구되면 자동으로 반영됩니다.`,
  };
}

/** 수동 동기화([지금 동기화]) 실행 결과에 맞는 피드백 배너 문구를 반환한다 */
export function formatManualSyncFeedback(result: SyncOfflineIntakeQueueResult): {
  type: 'success' | 'error';
  text: string;
} {
  if (result.syncedCount > 0 && result.remainingCount === 0) {
    return {
      type: 'success',
      text: `오프라인 복약 기록 ${result.syncedCount}건을 서버에 반영했습니다.`,
    };
  }
  if (result.syncedCount > 0 && result.remainingCount > 0) {
    return {
      type: 'error',
      text: `${result.syncedCount}건을 반영했으나 ${result.remainingCount}건이 남았습니다. 연결이 복구되면 다시 시도합니다.`,
    };
  }
  if (result.stoppedByTransientError) {
    return {
      type: 'error',
      text: '네트워크 또는 서버 연결이 불안정해 동기화를 완료하지 못했습니다. 연결이 복구되면 자동으로 반영됩니다.',
    };
  }
  return {
    type: 'success',
    text: '동기화할 오프라인 복약 기록이 없습니다.',
  };
}

