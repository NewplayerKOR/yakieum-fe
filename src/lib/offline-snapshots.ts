import { isTransientNetworkOrServerError } from '@/lib/api-client';
import {
  LEGACY_STORAGE_PREFIXES,
  STORAGE_PREFIXES,
  migrateLegacyStorageKey,
} from '@/lib/storage-migration';

export const SNAPSHOT_KEY_PREFIX = STORAGE_PREFIXES.SNAPSHOT;

export type SnapshotResource =
  | 'profiles'
  | 'profile-detail'
  | 'intake-logs'
  | 'medications'
  | 'medication-groups'
  | 'schedules'
  | 'calendar'
  | 'adherence';

export interface SnapshotScope {
  userId: number | null | undefined;
  profileId?: number | null;
  resource: SnapshotResource;
  variant?: string | null;
}

export interface SnapshotEnvelope<T> {
  savedAt: string;
  data: T;
}

const activeFallbackKeys = new Map<string, string>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** 사용자·프로필·리소스 단위의 localStorage 스냅샷 키를 생성한다 */
export function buildSnapshotStorageKey(scope: Omit<SnapshotScope, 'userId'> & { userId: number }): string {
  const parts = [`${SNAPSHOT_KEY_PREFIX}u:${scope.userId}`];
  if (scope.profileId !== undefined && scope.profileId !== null) {
    parts.push(`p:${scope.profileId}`);
  }
  parts.push(scope.resource);
  if (scope.variant !== undefined && scope.variant !== null && scope.variant !== '') {
    parts.push(scope.variant);
  }
  return parts.join(':');
}

/** localStorage에서 스냅샷 엔벨로프를 안전하게 조회한다 */
export function readSnapshot<T>(storageKey: string): SnapshotEnvelope<T> | null {
  try {
    if (storageKey.startsWith(SNAPSHOT_KEY_PREFIX)) {
      const legacyKey = `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}${storageKey.slice(SNAPSHOT_KEY_PREFIX.length)}`;
      migrateLegacyStorageKey(legacyKey, storageKey);
    }
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !('savedAt' in parsed) ||
      !('data' in parsed) ||
      typeof (parsed as { savedAt: unknown }).savedAt !== 'string'
    ) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return parsed as SnapshotEnvelope<T>;
  } catch {
    return null;
  }
}

/** localStorage에 스냅샷 엔벨로프를 저장한다 */
export function writeSnapshot<T>(storageKey: string, data: T): void {
  try {
    const envelope: SnapshotEnvelope<T> = {
      savedAt: new Date().toISOString(),
      data,
    };
    localStorage.setItem(storageKey, JSON.stringify(envelope));
  } catch {
    // 저장소 용량 초과나 프라이빗 브라우징 제한은 무시
  }
}

/** 현재 스냅샷 폴백 모드 활성 여부를 구독한다 (useSyncExternalStore 호환) */
export function subscribeSnapshotFallback(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 스냅샷 폴백 데이터를 렌더링 중인 쿼리가 하나 이상 있는지 반환한다 */
export function isSnapshotFallbackActive(): boolean {
  return activeFallbackKeys.size > 0;
}

export function markSnapshotFallbackActive(storageKey: string, savedAt: string): void {
  const prev = activeFallbackKeys.get(storageKey);
  if (prev === savedAt) {
    return;
  }
  activeFallbackKeys.set(storageKey, savedAt);
  notifyListeners();
}

export function clearSnapshotFallbackActive(storageKey: string): void {
  if (activeFallbackKeys.delete(storageKey)) {
    notifyListeners();
  }
}

/** 온라인 복구 시 재조회 전 기존 폴백 상태 플래그를 초기화한다 */
export function resetSnapshotFallbackFlags(): void {
  if (activeFallbackKeys.size === 0) {
    return;
  }
  activeFallbackKeys.clear();
  notifyListeners();
}

/** 로그아웃 또는 401/403 세션 만료 시 저장된 모든 읽기 전용 스냅샷을 일괄 삭제한다 */
export function clearAllOfflineSnapshots(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith(SNAPSHOT_KEY_PREFIX) || key.startsWith(LEGACY_STORAGE_PREFIXES.SNAPSHOT))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // 저장소 접근 제한 환경 무시
  } finally {
    resetSnapshotFallbackFlags();
  }
}

/**
 * 네트워크 조회 성공 시 userId·profileId 스코프로 스냅샷을 갱신하고,
 * 오프라인 또는 일시 장애(isTransientNetworkOrServerError) 시 저장된 스냅샷을 반환한다.
 */
export async function fetchWithSnapshotFallback<T>(params: {
  scope: SnapshotScope;
  fetcher: () => Promise<T>;
}): Promise<T> {
  const { scope, fetcher } = params;
  const userId = scope.userId;

  if (typeof userId !== 'number' || !Number.isInteger(userId) || userId <= 0) {
    return fetcher();
  }

  const storageKey = buildSnapshotStorageKey({
    userId,
    profileId: scope.profileId,
    resource: scope.resource,
    variant: scope.variant,
  });
  const cached = readSnapshot<T>(storageKey);

  if (typeof navigator !== 'undefined' && navigator.onLine === false && cached !== null) {
    markSnapshotFallbackActive(storageKey, cached.savedAt);
    return cached.data;
  }

  try {
    const fresh = await fetcher();
    writeSnapshot(storageKey, fresh);
    clearSnapshotFallbackActive(storageKey);
    return fresh;
  } catch (error) {
    if (isTransientNetworkOrServerError(error) && cached !== null) {
      markSnapshotFallbackActive(storageKey, cached.savedAt);
      return cached.data;
    }
    throw error;
  }
}
