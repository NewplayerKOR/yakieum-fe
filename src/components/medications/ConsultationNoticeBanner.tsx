import { ShieldAlert, Stethoscope } from 'lucide-react';
import { cn } from '@/lib/utils';

export const DEFAULT_CONSULTATION_NOTICE =
  '본 의약품 및 DUR 안전 정보는 참고용입니다. 실제 복용 및 변경·중단 여부는 반드시 담당 의사 또는 약사와 상담하세요.';

export const WARNING_CONSULTATION_NOTICE =
  '금기·주의가 감지된 의약품은 임의로 복용하거나 중단하지 말고, 처방·복용 전 반드시 담당 의사 또는 약사와 상담하세요.';

interface ConsultationNoticeBannerProps {
  notice?: string | null;
  hasDangerWarning?: boolean;
  hasWarning?: boolean;
  className?: string;
}

/** 의사·약사 상담 권고 안내 배너 */
export function ConsultationNoticeBanner({
  notice,
  hasDangerWarning = false,
  hasWarning = false,
  className,
}: ConsultationNoticeBannerProps) {
  const message = notice?.trim();
  if (!message) {
    return null;
  }

  const toneClass = hasDangerWarning
    ? 'border-danger-border bg-danger-bg text-danger-fg'
    : hasWarning
      ? 'border-warning-border bg-warning-bg text-warning-fg'
      : 'border-info-border bg-info-bg text-info-fg';

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed',
        toneClass,
        className,
      )}
    >
      {hasDangerWarning ? (
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Stethoscope className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{message}</span>
    </div>
  );
}
