import { AlertTriangle, Info, Pill, ShieldAlert } from 'lucide-react';
import { ConsultationNoticeBanner } from '@/components/medications/ConsultationNoticeBanner';
import { WarningBadges, resolveWarningSeverity } from '@/components/medications/WarningBadges';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import {
  DRUG_DATA_SOURCE_LABELS,
  type DrugDetail,
  type DrugDurSummary,
} from '@/services/drug.service';
import { WarningSeverity } from '@/types/enums';

const DETAIL_SECTIONS: Array<{ key: keyof DrugDetail; label: string }> = [
  { key: 'efcyQesitm', label: '효능·효과' },
  { key: 'useMethodQesitm', label: '용법·용량' },
  { key: 'pnDocText', label: '복약 안내문 (PN)' },
  { key: 'atpnWarnQesitm', label: '경고' },
  { key: 'atpnQesitm', label: '주의사항' },
  { key: 'intrcQesitm', label: '상호작용' },
  { key: 'seQesitm', label: '부작용' },
  { key: 'depositMethodQesitm', label: '보관법' },
];

const DUR_FLAG_DEFS: Array<{
  key: keyof Pick<
    DrugDurSummary,
    | 'hasAgeTaboo'
    | 'hasPregnancyTaboo'
    | 'hasElderlyCaution'
    | 'hasSplitCaution'
    | 'hasDosageCaution'
    | 'hasDurationCaution'
  >;
  label: string;
  variant: NonNullable<BadgeProps['variant']>;
  Icon: typeof ShieldAlert;
}> = [
  { key: 'hasAgeTaboo', label: '연령대 금기', variant: 'danger', Icon: ShieldAlert },
  { key: 'hasPregnancyTaboo', label: '임부금기', variant: 'danger', Icon: ShieldAlert },
  { key: 'hasElderlyCaution', label: '노인주의', variant: 'warning', Icon: AlertTriangle },
  { key: 'hasSplitCaution', label: '서방정 분할주의', variant: 'warning', Icon: AlertTriangle },
  { key: 'hasDosageCaution', label: '용량주의', variant: 'info', Icon: Info },
  { key: 'hasDurationCaution', label: '투여기간주의', variant: 'info', Icon: Info },
];

function DrugDurSummarySection({ durSummary }: { durSummary: DrugDurSummary | null }) {
  if (!durSummary) {
    return (
      <div className="rounded-lg border border-border-subtle bg-surface px-3 py-2.5 text-xs text-muted-foreground">
        식약처 DUR 요약 정보가 등록되어 있지 않거나 해당 사항이 없습니다.
      </div>
    );
  }

  const activeFlags = DUR_FLAG_DEFS.filter(({ key }) => Boolean(durSummary[key]));
  const hasAnyContent =
    activeFlags.length > 0 ||
    Boolean(durSummary.efficacyGroupName?.trim()) ||
    Boolean(durSummary.elderlyCautionContent?.trim()) ||
    Boolean(durSummary.pregnancyTabooContent?.trim());

  return (
    <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">식약처 DUR 안전 요약</p>
        {durSummary.efficacyGroupName?.trim() && (
          <Badge variant="outline">효능군: {durSummary.efficacyGroupName}</Badge>
        )}
      </div>

      {activeFlags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {activeFlags.map(({ key, label, variant, Icon }) => (
            <Badge key={key} variant={variant}>
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {hasAnyContent
            ? '등록된 DUR 금기·주의 세부 내용을 확인하세요.'
            : '식약처 DUR 주요 금기·주의 항목 해당 없음'}
        </p>
      )}

      {durSummary.pregnancyTabooContent?.trim() && (
        <p className="text-xs leading-relaxed text-danger-fg">
          <span className="font-semibold">임부금기 내용:</span> {durSummary.pregnancyTabooContent}
        </p>
      )}
      {durSummary.elderlyCautionContent?.trim() && (
        <p className="text-xs leading-relaxed text-warning-fg">
          <span className="font-semibold">노인주의 내용:</span> {durSummary.elderlyCautionContent}
        </p>
      )}
    </div>
  );
}

/** 의약품 상세 정보(구분·주성분·성상·허가상태·DUR 요약·상담 권고 배너·허가 상세) 공통 뷰 */
export function DrugDetailContent({
  detail,
  showHeader = true,
  sectionsMaxHeightClass = 'max-h-64',
}: {
  detail: DrugDetail;
  showHeader?: boolean;
  sectionsMaxHeightClass?: string;
}) {
  const warnings = detail.warnings ?? [];
  const hasDangerWarning = warnings.some(
    (warning) => resolveWarningSeverity(warning) === WarningSeverity.DANGER,
  );
  const hasWarning = warnings.length > 0;
  const trimmedCancelName = detail.cancelName?.trim() || null;
  const trimmedEtcOtcName = detail.etcOtcName?.trim() || null;
  const trimmedMainIngredient = detail.mainIngredient?.trim() || null;
  const trimmedChart = detail.chart?.trim() || null;
  const trimmedEntpName = detail.entpName?.trim() || null;
  const trimmedImageUrl = detail.itemImageUrl?.trim() || null;
  const isCanceledStatus = Boolean(trimmedCancelName && trimmedCancelName !== '정상');
  const populatedSections = DETAIL_SECTIONS.flatMap(({ key, label }) => {
    const raw = detail[key];
    if (typeof raw !== 'string' || !raw.trim()) {
      return [];
    }
    return [{ key, label, value: raw.trim() }];
  });

  return (
    <div className="space-y-3">
      {showHeader ? (
        <div className="flex items-start gap-3">
          {trimmedImageUrl ? (
            <img
              src={trimmedImageUrl}
              alt={detail.itemName}
              className="h-16 w-24 shrink-0 rounded-lg border border-border-subtle bg-surface object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
              <Pill className="h-6 w-6" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-base font-bold text-foreground break-words">{detail.itemName}</h3>
            {trimmedEntpName && (
              <p className="text-xs text-muted-foreground break-words">{trimmedEntpName}</p>
            )}
          </div>
        </div>
      ) : (
        trimmedImageUrl && (
          <img
            src={trimmedImageUrl}
            alt={detail.itemName}
            className="h-24 w-36 rounded-xl border border-border-subtle object-cover"
          />
        )
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {trimmedEtcOtcName && <Badge variant="outline">{trimmedEtcOtcName}</Badge>}
        <Badge variant="default">
          {DRUG_DATA_SOURCE_LABELS[detail.dataSource] ?? detail.dataSource}
        </Badge>
        {trimmedCancelName && (
          <Badge variant={isCanceledStatus ? 'warning' : 'outline'}>
            허가상태: {trimmedCancelName}
          </Badge>
        )}
      </div>

      {(trimmedMainIngredient || trimmedChart) && (
        <div className="space-y-1 rounded-lg bg-surface px-3 py-2 text-xs text-muted-foreground">
          {trimmedMainIngredient && (
            <p>
              <span className="font-semibold text-foreground">주성분:</span> {trimmedMainIngredient}
            </p>
          )}
          {trimmedChart && (
            <p>
              <span className="font-semibold text-foreground">성상:</span> {trimmedChart}
            </p>
          )}
        </div>
      )}

      <WarningBadges warnings={warnings} showDetails />

      <ConsultationNoticeBanner
        notice={detail.consultationNotice}
        hasDangerWarning={hasDangerWarning}
        hasWarning={hasWarning}
      />

      <DrugDurSummarySection durSummary={detail.durSummary ?? null} />

      {populatedSections.length > 0 ? (
        <dl className={`${sectionsMaxHeightClass} space-y-2.5 overflow-y-auto pr-1 text-sm`}>
          {populatedSections.map(({ key, label, value }) => (
            <div key={key} className="rounded-lg bg-surface p-3">
              <dt className="font-semibold text-foreground">{label}</dt>
              <dd className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="rounded-lg bg-surface p-3 text-xs text-muted-foreground">
          식약처에서 제공된 상세 효능·용법·주의사항 본문이 아직 등록되어 있지 않습니다.
        </div>
      )}
    </div>
  );
}
