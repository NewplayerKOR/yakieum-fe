import { WifiOff } from 'lucide-react';
import { useOfflineConnectionState } from '@/lib/offline-write-guard';
import { cn } from '@/lib/utils';

interface OfflineNoticeProps {
  actionLabel: string;
  className?: string;
}

/**
 * 오프라인 또는 서버 연결 대기 상태에서 큐 미지원 작업(의약품 검색, 약물/스케줄·공유 관리 등)에 대한
 * 명확하고 비차단적인 안내 배너를 표시한다.
 */
export function OfflineNotice({ actionLabel, className }: OfflineNoticeProps) {
  const { isOfflineOrWaiting } = useOfflineConnectionState();
  if (!isOfflineOrWaiting) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start gap-2 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2.5 text-xs font-medium text-warning-fg sm:text-sm',
        className,
      )}
    >
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">
        오프라인 또는 서버 연결 대기 상태입니다. {actionLabel} 작업은 연결이 복구된 뒤 다시
        시도해 주세요. (입력 내용은 유지됩니다.)
      </span>
    </div>
  );
}
