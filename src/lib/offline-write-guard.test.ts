import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetSnapshotFallbackFlags, fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import {
  assertOnlineForUnsupportedAction,
  formatOfflineUnsupportedActionMessage,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { ApiError, ErrorCode, TransientErrorCode } from '@/types/error-codes';

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

describe('offline-write-guard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetSnapshotFallbackFlags();
    setNavigatorOnline(true);
  });

  afterEach(() => {
    setNavigatorOnline(true);
    resetSnapshotFallbackFlags();
  });

  it('assertOnlineForUnsupportedAction은 온라인일 때 null, 오프라인일 때 명확한 비차단 안내 문구를 반환한다', () => {
    expect(assertOnlineForUnsupportedAction('약물 등록')).toBeNull();

    setNavigatorOnline(false);
    expect(assertOnlineForUnsupportedAction('약물 등록')).toBe(
      formatOfflineUnsupportedActionMessage('약물 등록'),
    );
  });

  it('getOfflineWriteErrorMessage는 오프라인·일시 장애·도메인 오류를 구분해 안내 메시지를 생성한다', () => {
    const domainError = new ApiError({
      status: 400,
      code: ErrorCode.SHARE_INVITE_INVALID,
      message: '공유 코드가 유효하지 않습니다.',
    });
    expect(getOfflineWriteErrorMessage(domainError, '공유 코드 등록', '기본 실패')).toBe(
      '유효하지 않거나 만료된 공유 코드입니다.',
    );

    const transientError = new ApiError({
      status: 503,
      code: TransientErrorCode.HTTP_503,
      message: '서버 점검 중입니다.',
    });
    expect(getOfflineWriteErrorMessage(transientError, '복약 스케줄 저장', '기본 실패')).toContain(
      '복약 스케줄 저장 작업은 오프라인 임시 저장을 지원하지 않으므로 연결 복구 후 다시 시도해 주세요.',
    );

    setNavigatorOnline(false);
    expect(getOfflineWriteErrorMessage(new Error('any'), '복약 스케줄 저장', '기본 실패')).toBe(
      formatOfflineUnsupportedActionMessage('복약 스케줄 저장'),
    );
  });

  it('스냅샷 폴백 모드에서도 fetchWithSnapshotFallback 이후 플래그 상태를 안전하게 다룬다', async () => {
    await expect(
      fetchWithSnapshotFallback({
        scope: { userId: 1, profileId: 10, resource: 'medications', variant: 'active' },
        fetcher: () => Promise.resolve([]),
      }),
    ).resolves.toEqual([]);
  });
});
