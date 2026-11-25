import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SNAPSHOT_KEY_PREFIX,
  buildSnapshotStorageKey,
  clearAllOfflineSnapshots,
  fetchWithSnapshotFallback,
  isSnapshotFallbackActive,
  resetSnapshotFallbackFlags,
} from './offline-snapshots';
import { LEGACY_STORAGE_PREFIXES } from './storage-migration';
import { ApiError, ErrorCode, TransientErrorCode } from '@/types/error-codes';

describe('offline-snapshots 읽기 전용 스냅샷 폴백 계층', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetSnapshotFallbackFlags();
  });

  afterEach(() => {
    resetSnapshotFallbackFlags();
  });

  it('userId·profileId 스코프로 조회 결과를 저장하고 일시 장애(503/ERR_NETWORK) 및 오프라인 시 스냅샷을 반환한다', async () => {
    const scope = {
      userId: 1,
      profileId: 12,
      resource: 'intake-logs' as const,
      variant: '2026-11-15',
    };

    const liveData = { profileId: 12, logs: [{ intakeLogId: 501, status: 'PENDING' }] };
    const result1 = await fetchWithSnapshotFallback({
      scope,
      fetcher: async () => liveData,
    });
    expect(result1).toEqual(liveData);
    expect(isSnapshotFallbackActive()).toBe(false);

    // 다른 사용자(userId: 2)는 userId: 1의 스냅샷을 참조할 수 없다
    await expect(
      fetchWithSnapshotFallback({
        scope: { ...scope, userId: 2 },
        fetcher: async () => {
          throw new ApiError({
            status: 503,
            code: TransientErrorCode.HTTP_503,
            message: 'Unavailable',
          });
        },
      }),
    ).rejects.toBeInstanceOf(ApiError);

    // 동일 사용자(userId: 1)가 503 일시 장애를 겪으면 저장된 스냅샷을 폴백 반환하고 폴백 상태를 활성화한다
    const fallbackResult = await fetchWithSnapshotFallback({
      scope,
      fetcher: async () => {
        throw new ApiError({
          status: 503,
          code: TransientErrorCode.HTTP_503,
          message: 'Unavailable',
        });
      },
    });
    expect(fallbackResult).toEqual(liveData);
    expect(isSnapshotFallbackActive()).toBe(true);

    // navigator.onLine === false 환경에서도 즉시 스냅샷 폴백 반환
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const offlineFetcher = vi.fn().mockResolvedValue({ unexpected: true });
    const offlineResult = await fetchWithSnapshotFallback({
      scope,
      fetcher: offlineFetcher,
    });
    expect(offlineFetcher).not.toHaveBeenCalled();
    expect(offlineResult).toEqual(liveData);
  });

  it('401/403 인증 오류는 스냅샷으로 대체하지 않고 그대로 예외를 전파한다', async () => {
    const scope = { userId: 1, resource: 'profiles' as const };
    await fetchWithSnapshotFallback({
      scope,
      fetcher: async () => [{ profileId: 10, name: '본인' }],
    });

    await expect(
      fetchWithSnapshotFallback({
        scope,
        fetcher: async () => {
          throw new ApiError({
            status: 401,
            code: ErrorCode.AUTH_UNAUTHORIZED,
            message: 'Unauthorized',
          });
        },
      }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('clearAllOfflineSnapshots 호출 시 스냅샷 키만 일괄 삭제하고 타 설정 키는 유지한다', async () => {
    expect(SNAPSHOT_KEY_PREFIX).toBe('yakieum-snapshot:v1:');
    localStorage.setItem('yakieum-theme', 'dark');
    const schedulesKey = buildSnapshotStorageKey({ userId: 1, profileId: 12, resource: 'schedules' });
    const calendarKey = buildSnapshotStorageKey({
      userId: 1,
      profileId: 12,
      resource: 'calendar',
      variant: '2026-11',
    });
    const legacySnapshotKey = `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}u:1:p:12:adherence`;
    localStorage.setItem(
      legacySnapshotKey,
      JSON.stringify({ savedAt: '2026-11-15T00:00:00.000Z', data: { rate: 100 } }),
    );

    await fetchWithSnapshotFallback({
      scope: { userId: 1, profileId: 12, resource: 'schedules' },
      fetcher: async () => [{ scheduleId: 1 }],
    });
    await fetchWithSnapshotFallback({
      scope: { userId: 1, profileId: 12, resource: 'calendar', variant: '2026-11' },
      fetcher: async () => ({ year: 2026, month: 11, days: [] }),
    });

    expect(localStorage.getItem(schedulesKey)).toContain('scheduleId');
    expect(localStorage.getItem(calendarKey)).toContain('"month":11');

    clearAllOfflineSnapshots();

    expect(localStorage.getItem(schedulesKey)).toBeNull();
    expect(localStorage.getItem(calendarKey)).toBeNull();
    expect(localStorage.getItem(legacySnapshotKey)).toBeNull();
    expect(localStorage.getItem('yakieum-theme')).toBe('dark');
    expect(isSnapshotFallbackActive()).toBe(false);
    expect(
      Object.keys(localStorage).some(
        (k) => k.startsWith(SNAPSHOT_KEY_PREFIX) || k.startsWith(LEGACY_STORAGE_PREFIXES.SNAPSHOT),
      ),
    ).toBe(false);
  });

  it('구 phill-log-snapshot:v1:* 스냅샷이 있으면 오프라인 폴백 조회 시 yakieum-snapshot:v1:*로 1회 이관한다', async () => {
    const scope = {
      userId: 1,
      profileId: 12,
      resource: 'profiles' as const,
    };
    const nextKey = buildSnapshotStorageKey(scope);
    const legacyKey = `${LEGACY_STORAGE_PREFIXES.SNAPSHOT}${nextKey.slice(SNAPSHOT_KEY_PREFIX.length)}`;
    const legacyData = [{ profileId: 12, name: '어머니' }];
    localStorage.setItem(
      legacyKey,
      JSON.stringify({ savedAt: '2026-11-25T00:00:00.000Z', data: legacyData }),
    );

    const fallback = await fetchWithSnapshotFallback({
      scope,
      fetcher: async () => {
        throw new ApiError({
          status: 503,
          code: TransientErrorCode.HTTP_503,
          message: 'Unavailable',
        });
      },
    });

    expect(fallback).toEqual(legacyData);
    expect(localStorage.getItem(nextKey)).toContain('어머니');
    expect(localStorage.getItem(legacyKey)).toBeNull();
  });
});
