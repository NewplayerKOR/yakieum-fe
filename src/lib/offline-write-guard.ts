import { useSyncExternalStore } from 'react';
import { isTransientNetworkOrServerError } from '@/lib/api-client';
import {
  isSnapshotFallbackActive,
  subscribeSnapshotFallback,
} from '@/lib/offline-snapshots';
import { getErrorMessage } from '@/types/error-codes';

function subscribeNetworkOnline(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** 현재 브라우저 네트워크가 온라인 상태인지 반환한다 */
export function isNetworkOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/** 네트워크 연결 상태 및 스냅샷 폴백(연결 대기) 모드를 구독한다 */
export function useOfflineConnectionState(): {
  isOnline: boolean;
  isFallbackActive: boolean;
  isOfflineOrWaiting: boolean;
} {
  const isOnline = useSyncExternalStore(subscribeNetworkOnline, isNetworkOnline);
  const isFallbackActive = useSyncExternalStore(
    subscribeSnapshotFallback,
    isSnapshotFallbackActive,
  );
  return {
    isOnline,
    isFallbackActive,
    isOfflineOrWaiting: !isOnline || isFallbackActive,
  };
}

/** 오프라인 큐 미지원 작업 시도 시 비차단 안내 문구를 생성한다 */
export function formatOfflineUnsupportedActionMessage(actionLabel: string): string {
  return `현재 오프라인 상태여서 ${actionLabel} 작업을 진행할 수 없습니다. 입력 내용은 유지되며, 연결이 복구된 뒤 다시 시도해 주세요.`;
}

/**
 * 큐 미지원 온라인 전용 작업을 실행하기 전 오프라인 여부를 확인한다.
 * 오프라인이면 안내 문구를 반환하고, 온라인이면 null을 반환한다.
 */
export function assertOnlineForUnsupportedAction(actionLabel: string): string | null {
  if (!isNetworkOnline()) {
    return formatOfflineUnsupportedActionMessage(actionLabel);
  }
  return null;
}

/**
 * 큐 미지원 쓰기/검색 요청 실패 시 오프라인·일시 장애 맥락을 포함한 안내 문구를 반환한다.
 */
export function getOfflineWriteErrorMessage(
  error: unknown,
  actionLabel: string,
  fallback: string,
): string {
  if (!isNetworkOnline()) {
    return formatOfflineUnsupportedActionMessage(actionLabel);
  }
  const baseMessage = getErrorMessage(error, fallback);
  if (isTransientNetworkOrServerError(error)) {
    return `${baseMessage} (${actionLabel} 작업은 오프라인 임시 저장을 지원하지 않으므로 연결 복구 후 다시 시도해 주세요.)`;
  }
  return baseMessage;
}
