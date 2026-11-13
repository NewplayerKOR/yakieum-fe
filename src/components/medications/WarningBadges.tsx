import { AlertTriangle, PackageX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { DrugWarning } from '@/services/drug.service';

const WARNING_TARGET_LABELS: Record<string, string> = {
  CHILD: '소아 주의',
  SENIOR: '고령자 주의',
  ALLERGY: '알레르기 주의',
};

/** 프로필 맞춤형 주의 배지(소아/고령/알레르기) 및 잔여 수량 부족 경고 렌더링 */
export function WarningBadges({
  warnings,
  lowStockWarning = false,
  showDetails = false,
}: {
  warnings?: DrugWarning[];
  lowStockWarning?: boolean;
  showDetails?: boolean;
}) {
  const hasWarnings = Boolean(warnings && warnings.length > 0);
  if (!hasWarnings && !lowStockWarning) {
    return null;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {warnings?.map((warning, idx) => (
          <Badge key={`${warning.type}-${warning.target}-${idx}`} variant="missed">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{WARNING_TARGET_LABELS[warning.target] ?? warning.target}</span>
          </Badge>
        ))}
        {lowStockWarning && (
          <Badge variant="pending">
            <PackageX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>잔여 수량 부족 (3회분 이하)</span>
          </Badge>
        )}
      </div>

      {showDetails && hasWarnings && (
        <ul className="space-y-1 rounded-xl border border-missed-border bg-missed-bg px-3.5 py-2.5 text-xs font-medium text-missed-fg">
          {warnings!.map((warning, idx) => (
            <li key={`${warning.type}-${idx}`}>{warning.message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
