import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface OfflineSyncBannerProps {
  pendingCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
}

/**
 * 오프라인 임시 저장된 복약 체크 대기 건수와 수동 동기화([지금 동기화]) 버튼을 표시하는 공용 배너
 */
export function OfflineSyncBanner({
  pendingCount,
  isSyncing,
  onSyncNow,
}: OfflineSyncBannerProps) {
  if (pendingCount <= 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm font-medium text-warning-fg"
    >
      <div className="flex min-w-0 items-center gap-2">
        <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">
          오프라인 임시 저장 {pendingCount}건 · 연결 복구 시 자동 반영됩니다.
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isSyncing}
        onClick={onSyncNow}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          aria-hidden="true"
        />
        {isSyncing ? '동기화 중...' : '지금 동기화'}
      </Button>
    </div>
  );
}
