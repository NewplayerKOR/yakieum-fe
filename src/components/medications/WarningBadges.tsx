import { AlertTriangle, Info, PackageX, ShieldAlert } from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { DrugWarning } from '@/services/drug.service';
import { DrugWarningType, WarningSeverity, WarningSource } from '@/types/enums';

export const WARNING_TYPE_LABELS: Record<string, string> = {
  [DrugWarningType.AGE_CAUTION]: '연령 주의',
  [DrugWarningType.ALLERGY_CONTRAINDICATION]: '알레르기 주의',
  [DrugWarningType.PREGNANCY_CONTRAINDICATION]: '임부금기',
  [DrugWarningType.CONCOMITANT_CONTRAINDICATION]: '병용금기',
  [DrugWarningType.EFFICACY_DUPLICATION]: '효능군 중복',
  [DrugWarningType.SPLIT_CAUTION]: '서방정 분할 주의',
  [DrugWarningType.DOSAGE_LIMIT]: '용량 주의',
  [DrugWarningType.DURATION_LIMIT]: '투여기간 주의',
};

export const WARNING_SOURCE_LABELS: Record<string, string> = {
  [WarningSource.DUR]: '식약처 DUR',
  [WarningSource.LABEL_TEXT]: '허가 주의사항',
  [WarningSource.PROFILE_MEMO]: '프로필 알레르기 메모',
};

const SEVERITY_ORDER: Record<string, number> = {
  [WarningSeverity.DANGER]: 0,
  [WarningSeverity.WARNING]: 1,
  [WarningSeverity.INFO]: 2,
};

interface SeverityMeta {
  badgeVariant: NonNullable<BadgeProps['variant']>;
  label: string;
  cardClass: string;
  Icon: typeof ShieldAlert;
}

export const SEVERITY_META: Record<WarningSeverity, SeverityMeta> = {
  [WarningSeverity.DANGER]: {
    badgeVariant: 'danger',
    label: '금기',
    cardClass: 'border-danger-border bg-danger-bg text-danger-fg',
    Icon: ShieldAlert,
  },
  [WarningSeverity.WARNING]: {
    badgeVariant: 'warning',
    label: '주의',
    cardClass: 'border-warning-border bg-warning-bg text-warning-fg',
    Icon: AlertTriangle,
  },
  [WarningSeverity.INFO]: {
    badgeVariant: 'info',
    label: '참고',
    cardClass: 'border-info-border bg-info-bg text-info-fg',
  Icon: Info,
  },
};

export function resolveWarningSeverity(warning: Pick<DrugWarning, 'type' | 'severity'>): WarningSeverity {
  if (
    warning.severity === WarningSeverity.DANGER ||
    warning.severity === WarningSeverity.WARNING ||
    warning.severity === WarningSeverity.INFO
  ) {
    return warning.severity;
  }
  if (
    warning.type === DrugWarningType.PREGNANCY_CONTRAINDICATION ||
    warning.type === DrugWarningType.CONCOMITANT_CONTRAINDICATION
  ) {
    return WarningSeverity.DANGER;
  }
  if (warning.type === DrugWarningType.DOSAGE_LIMIT || warning.type === DrugWarningType.DURATION_LIMIT) {
    return WarningSeverity.INFO;
  }
  return WarningSeverity.WARNING;
}

export function getWarningTypeLabel(warning: Pick<DrugWarning, 'type' | 'severity' | 'target'>): string {
  if (warning.type === DrugWarningType.AGE_CAUTION) {
    const severity = resolveWarningSeverity(warning);
    if (warning.target === 'SENIOR') {
      return '고령자 주의';
    }
    if (warning.target === 'CHILD') {
      return severity === WarningSeverity.DANGER ? '특정연령대 금기' : '소아 주의';
    }
    return severity === WarningSeverity.DANGER ? '특정연령대 금기' : '연령 주의';
  }
  return WARNING_TYPE_LABELS[warning.type] ?? warning.type;
}

export function sortWarningsBySeverity<T extends Pick<DrugWarning, 'type' | 'severity'>>(
  warnings: readonly T[],
): T[] {
  return [...warnings].sort((a, b) => {
    const rankA = SEVERITY_ORDER[resolveWarningSeverity(a)] ?? 99;
    const rankB = SEVERITY_ORDER[resolveWarningSeverity(b)] ?? 99;
    return rankA - rankB;
  });
}

/** DUR 및 프로필 맞춤형 3단계 경고 배지(DANGER/WARNING/INFO) · 교차 충돌 대상 · 상세 사유 렌더링 */
export function WarningBadges({
  warnings,
  lowStockWarning = false,
  showDetails = false,
}: {
  warnings?: DrugWarning[];
  lowStockWarning?: boolean;
  showDetails?: boolean;
}) {
  const sortedWarnings = warnings && warnings.length > 0 ? sortWarningsBySeverity(warnings) : [];
  const hasWarnings = sortedWarnings.length > 0;
  if (!hasWarnings && !lowStockWarning) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {sortedWarnings.map((warning, idx) => {
          const severity = resolveWarningSeverity(warning);
          const meta = SEVERITY_META[severity];
          const Icon = meta.Icon;
          const label = getWarningTypeLabel(warning);
          const conflictName = warning.conflictingItemName ?? warning.conflictingItemSeq;

          return (
              <Badge
                key={`${warning.type}-${warning.target}-${warning.conflictingItemSeq ?? 'single'}-${idx}`}
                variant={meta.badgeVariant}
                className="max-w-full"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {conflictName && (
                  <span className="min-w-0 break-words font-normal">({conflictName})</span>
                )}
                <span className="sr-only">심각도: {meta.label}</span>
              </Badge>
          );
        })}
        {lowStockWarning && (
          <Badge variant="warning">
            <PackageX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>잔여 수량 부족 (3회분 이하)</span>
          </Badge>
        )}
      </div>

      {showDetails && hasWarnings && (
        <ul className="space-y-2">
          {sortedWarnings.map((warning, idx) => {
            const severity = resolveWarningSeverity(warning);
            const meta = SEVERITY_META[severity];
            const Icon = meta.Icon;
            const label = getWarningTypeLabel(warning);
            const sourceLabel = WARNING_SOURCE_LABELS[warning.source] ?? warning.source;
            const conflictName = warning.conflictingItemName ?? warning.conflictingItemSeq;

            return (
              <li
                key={`${warning.type}-${warning.target}-${warning.conflictingItemSeq ?? 'single'}-detail-${idx}`}
                className={`min-w-0 rounded-xl border px-3.5 py-2.5 text-xs ${meta.cardClass}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    [{meta.label}] {label}
                  </span>
                  {sourceLabel && (
                    <span className="max-w-full rounded-md border border-current/25 px-1.5 py-0.5 text-[11px] font-medium break-words">
                      {sourceLabel}
                    </span>
                  )}
                  {conflictName && (
                    <span className="max-w-full rounded-md border border-current/25 px-1.5 py-0.5 text-[11px] font-medium break-words">
                      충돌 약품: {conflictName}
                      {warning.conflictingMedicationId != null ? ' (기존 복용 약물)' : ''}
                    </span>
                  )}
                </div>
                <p className="mt-1 font-medium leading-relaxed break-words">{warning.message}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
