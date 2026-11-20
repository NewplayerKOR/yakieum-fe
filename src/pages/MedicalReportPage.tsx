import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  FileText,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useProfileContext } from '@/lib/profile';
import { DOSAGE_UNIT_LABELS } from '@/services/medication.service';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';
import * as reportService from '@/services/report.service';
import { MEDICAL_REPORT_DAY_OPTIONS } from '@/services/report.service';
import { SYMPTOM_SEVERITY_META } from '@/services/symptom.service';
import { Gender, WarningSeverity } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const GENDER_LABELS: Record<Gender, string> = {
  MALE: '남성',
  FEMALE: '여성',
  OTHER: '기타',
};

function formatReportDateTime(isoString: string | null): string {
  if (!isoString) return '-';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

function resolveDurBadgeVariant(severity: WarningSeverity): 'danger' | 'warning' | 'info' {
  if (severity === WarningSeverity.DANGER) return 'danger';
  if (severity === WarningSeverity.WARNING) return 'warning';
  return 'info';
}

/**
 * 병원·약국 진료실 제시 및 인쇄(PDF 저장)용 통합 복약 요약 리포트 페이지 (`/report`).
 */
export function MedicalReportPage() {
  const { selectedProfileId } = useProfileContext();
  const [days, setDays] = useState<number>(30);

  const reportQuery = useQuery({
    queryKey: ['reports', 'medical-summary', selectedProfileId, days],
    queryFn: () => reportService.getMedicalSummaryReport(selectedProfileId!, days),
    enabled: selectedProfileId !== null,
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between print:hidden">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 shrink-0 text-icon-brand" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              병원·약국 진료 요약 리포트
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            진료 시 의사·약사에게 제시하거나 인쇄/PDF로 저장할 수 있는 통합 복약 요약서입니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/calendar" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            캘린더로 돌아가기
          </Link>
          <Button
            type="button"
            size="sm"
            disabled={!reportQuery.data}
            onClick={handlePrint}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            인쇄 / PDF 저장
          </Button>
        </div>
      </section>

      <div
        className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-subtle p-3 print:hidden"
        role="group"
        aria-label="리포트 조회 기간 선택"
      >
        <span className="text-xs font-semibold text-muted-foreground">조회 기간:</span>
        {MEDICAL_REPORT_DAY_OPTIONS.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={days === option ? 'default' : 'outline'}
            aria-pressed={days === option}
            onClick={() => setDays(option)}
          >
            최근 {option}일
          </Button>
        ))}
      </div>

      {selectedProfileId === null ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            프로필 정보를 불러오는 중입니다...
          </CardContent>
        </Card>
      ) : reportQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            진료 요약 리포트를 생성하는 중입니다...
          </CardContent>
        </Card>
      ) : reportQuery.isError ? (
        <Card>
          <CardContent className="space-y-3 py-8">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {getErrorMessage(reportQuery.error, '진료 요약 리포트를 불러오지 못했습니다.')}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void reportQuery.refetch()}
            >
              다시 시도
            </Button>
          </CardContent>
        </Card>
      ) : reportQuery.data ? (
        <article className="medical-report-print-area space-y-5 rounded-2xl border border-border-subtle bg-surface p-4 text-foreground sm:p-6">
          <header className="print-avoid-break border-b border-border-subtle pb-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-foreground">필로그 복약 요약 리포트</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  조회 기간: {reportQuery.data.periodStartDate} ~ {reportQuery.data.periodEndDate} (
                  {reportQuery.data.days}일)
                </p>
              </div>
              <p className="text-xs tabular-nums text-caption">
                생성 일시: {formatReportDateTime(reportQuery.data.generatedAt)}
              </p>
            </div>
          </header>

          {/* 1. 대상자 정보 */}
          <section className="print-avoid-break space-y-2.5" aria-label="대상자 정보">
            <h3 className="text-base font-bold text-foreground">1. 복용 대상자 정보</h3>
            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle/60 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-caption">성명 · 관계</dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {reportQuery.data.patientInfo.name} (
                  {RELATIONSHIP_LABELS[reportQuery.data.patientInfo.relationship] ??
                    reportQuery.data.patientInfo.relationship}
                  )
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-caption">생년월일 · 나이</dt>
                <dd className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {reportQuery.data.patientInfo.birthDate ?? '미입력'}
                  {reportQuery.data.patientInfo.age !== null
                    ? ` (만 ${reportQuery.data.patientInfo.age}세)`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-caption">성별 · 임신·수유</dt>
                <dd className="mt-0.5 font-semibold text-foreground">
                  {reportQuery.data.patientInfo.gender
                    ? GENDER_LABELS[reportQuery.data.patientInfo.gender]
                    : '미입력'}
                  {' · '}
                  {reportQuery.data.patientInfo.pregnantOrNursing ? '임신·수유·임신 계획 중' : '해당 없음'}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs font-medium text-caption">알레르기 · 특이사항 메모</dt>
                <dd className="mt-0.5 font-medium text-foreground break-words">
                  {reportQuery.data.patientInfo.allergyMemo || '등록된 알레르기 정보 없음'}
                </dd>
              </div>
            </dl>
          </section>

          {/* 2. DUR 경고 및 상담 권고 */}
          {(reportQuery.data.consultationNotice || reportQuery.data.durWarnings.length > 0) && (
            <section className="print-avoid-break space-y-2.5" aria-label="DUR 경고 및 상담 권고">
              <h3 className="flex items-center gap-1.5 text-base font-bold text-foreground">
                <ShieldAlert className="h-4 w-4 text-warning-fg" aria-hidden="true" />
                2. DUR 주의 · 금기 및 의료진 상담 안내
              </h3>
              {reportQuery.data.consultationNotice && (
                <div className="rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-sm font-medium text-warning-fg">
                  {reportQuery.data.consultationNotice}
                </div>
              )}
              {reportQuery.data.durWarnings.length > 0 && (
                <ul className="space-y-2">
                  {reportQuery.data.durWarnings.map((warning, idx) => (
                    <li
                      key={`${warning.warningType}-${idx}`}
                      className="rounded-xl border border-border-subtle bg-subtle/50 p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={resolveDurBadgeVariant(warning.severity)}
                          className="px-2 py-0.5 text-xs"
                        >
                          {warning.severity}
                        </Badge>
                        <span className="font-semibold text-foreground">
                          {warning.relatedMedicationNames.join(', ')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground break-words">
                        {warning.message}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* 3. 활성 복용 약물 및 스케줄 */}
          <section className="space-y-2.5" aria-label="활성 복용 약물 및 스케줄">
            <h3 className="text-base font-bold text-foreground">
              3. 현재 복용 중인 약물 ({reportQuery.data.activeMedications.length}종)
            </h3>
            {reportQuery.data.activeMedications.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-subtle/40 px-4 py-4 text-sm text-muted-foreground">
                현재 활성 상태로 등록된 복용 약물이 없습니다.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-subtle text-xs font-semibold text-muted-foreground">
                      <th scope="col" className="px-3 py-2.5">
                        약물명 / 성분
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        1회 복용량
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        복약 스케줄 / 유형
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        잔여 수량
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportQuery.data.activeMedications.map((med) => (
                      <tr
                        key={med.medicationId}
                        className="print-avoid-break border-b border-border-subtle last:border-b-0"
                      >
                        <th scope="row" className="px-3 py-2.5 align-top font-semibold text-foreground">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{med.displayName}</span>
                            {med.groupName && (
                              <Badge variant="default" className="px-2 py-0.5 text-xs">
                                {med.groupName}
                              </Badge>
                            )}
                            {med.prn && (
                              <Badge variant="info" className="px-2 py-0.5 text-xs">
                                필요시(PRN)
                              </Badge>
                            )}
                          </div>
                          {med.mainIngredient && (
                            <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                              주성분: {med.mainIngredient}
                            </p>
                          )}
                        </th>
                        <td className="px-3 py-2.5 align-top tabular-nums">
                          {med.dosageAmount}
                          {DOSAGE_UNIT_LABELS[med.dosageUnit]}
                        </td>
                        <td className="px-3 py-2.5 align-top text-xs text-muted-foreground">
                          {med.scheduleSummaries.length > 0
                            ? med.scheduleSummaries.join(', ')
                            : med.prn
                              ? '필요시 복용 (정기 스케줄 없음)'
                              : '등록된 스케줄 없음'}
                        </td>
                        <td className="px-3 py-2.5 align-top tabular-nums">
                          {med.remainingQuantity !== null
                            ? `${med.remainingQuantity}${DOSAGE_UNIT_LABELS[med.dosageUnit]}`
                            : '-'}
                          {med.daysRemaining !== null ? ` (D-${med.daysRemaining})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 4. 기간별 복약 순응도 요약 */}
          <section className="print-avoid-break space-y-2.5" aria-label="복약 순응도 요약">
            <h3 className="text-base font-bold text-foreground">4. 기간별 복약 순응도 요약</h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-xl border border-border-subtle bg-subtle/60 p-3">
                <span className="block text-xs text-caption">전체 순응도</span>
                <span className="text-xl font-extrabold tabular-nums text-primary">
                  {reportQuery.data.adherenceSummary.adherenceRate.toFixed(1)}%
                </span>
              </div>
              <div className="rounded-xl border border-border-subtle bg-subtle/60 p-3">
                <span className="block text-xs text-caption">총 예정</span>
                <span className="text-lg font-bold tabular-nums text-foreground">
                  {reportQuery.data.adherenceSummary.totalCount}건
                </span>
              </div>
              <div className="rounded-xl border border-taken-border bg-taken-bg p-3">
                <span className="block text-xs text-taken-fg">복용 완료</span>
                <span className="text-lg font-bold tabular-nums text-taken-fg">
                  {reportQuery.data.adherenceSummary.takenCount}건
                </span>
              </div>
              <div className="rounded-xl border border-missed-border bg-missed-bg p-3">
                <span className="block text-xs text-missed-fg">미복용</span>
                <span className="text-lg font-bold tabular-nums text-missed-fg">
                  {reportQuery.data.adherenceSummary.missedCount}건
                </span>
              </div>
              <div className="rounded-xl border border-skipped-border bg-skipped-bg p-3">
                <span className="block text-xs text-skipped-fg">건너뜀</span>
                <span className="text-lg font-bold tabular-nums text-skipped-fg">
                  {reportQuery.data.adherenceSummary.skippedCount}건
                </span>
              </div>
            </div>
          </section>

          {/* 5. 필요시 복용(PRN) 요약 */}
          <section className="print-avoid-break space-y-2.5" aria-label="필요시 복용 요약">
            <h3 className="text-base font-bold text-foreground">
              5. 필요시 복용(PRN) 요약 (총 {reportQuery.data.recentPrnSummary.totalPrnCount}회)
            </h3>
            {reportQuery.data.recentPrnSummary.byMedication.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-subtle/40 px-4 py-4 text-sm text-muted-foreground">
                조회 기간 내 필요시 복용(PRN) 기록이 없습니다.
              </p>
            ) : (
              <ul className="space-y-2">
                {reportQuery.data.recentPrnSummary.byMedication.map((item) => (
                  <li
                    key={item.medicationId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-subtle/50 px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{item.displayName}</span>
                      <Badge variant="outline" className="px-2 py-0.5 text-xs">
                        {item.doseCount}회 복용
                      </Badge>
                      {item.safetyOverrideCount > 0 && (
                        <Badge variant="warning" className="px-2 py-0.5 text-xs">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          안전 가드 초과 {item.safetyOverrideCount}회
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs tabular-nums text-caption">
                      최근 복용: {formatReportDateTime(item.lastTakenAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 6. 최근 이상반응·증상 기록 */}
          <section className="space-y-2.5" aria-label="최근 이상반응 및 증상 기록">
            <h3 className="text-base font-bold text-foreground">
              6. 최근 이상반응 · 증상 기록 ({reportQuery.data.recentSymptoms.length}건)
            </h3>
            {reportQuery.data.recentSymptoms.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-subtle/40 px-4 py-4 text-sm text-muted-foreground">
                조회 기간 내 기록된 이상반응·증상 메모가 없습니다.
              </p>
            ) : (
              <ul className="space-y-2">
                {reportQuery.data.recentSymptoms.map((symptom) => {
                  const meta = SYMPTOM_SEVERITY_META[symptom.severity];
                  return (
                    <li
                      key={symptom.symptomLogId}
                      className="print-avoid-break rounded-xl border border-border-subtle bg-subtle/50 p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.badgeVariant} className="px-2 py-0.5 text-xs">
                          {meta.label}
                        </Badge>
                        {symptom.medicationName && (
                          <Badge variant="outline" className="px-2 py-0.5 text-xs">
                            {symptom.medicationName}
                          </Badge>
                        )}
                        <span className="text-xs tabular-nums text-caption">
                          {formatReportDateTime(symptom.occurredAt)}
                        </span>
                      </div>
                      {symptom.symptoms.length > 0 && (
                        <p className="mt-1.5 font-semibold text-foreground">
                          증상: {symptom.symptoms.join(', ')}
                        </p>
                      )}
                      {symptom.memo && (
                        <p className="mt-0.5 text-xs text-muted-foreground break-words">
                          {symptom.memo}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </article>
      ) : null}
    </div>
  );
}
