import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ConsultationNoticeBanner } from '@/components/medications/ConsultationNoticeBanner';
import { DrugSearchPanel } from '@/components/medications/DrugSearchPanel';
import { MedicationImage } from '@/components/medications/MedicationImage';
import {
  SEVERITY_META,
  WARNING_TYPE_LABELS,
  WarningBadges,
} from '@/components/medications/WarningBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as drugService from '@/services/drug.service';
import type { DrugDetail, DrugSearchItem } from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import {
  MAX_DUR_CHECK_ITEMS,
  MAX_GROUP_NAME_LENGTH,
  type DurCheckDrugItem,
  type DurCheckResponse,
  type Medication,
} from '@/services/medication.service';
import { DosageUnit } from '@/types/enums';

interface PrescriptionDurCheckModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number | null;
  canEdit: boolean;
  activeMedications?: Medication[];
  onSelectDrugForRegistration: (drug: DrugDetail) => void;
  onBatchRegistered: (createdCount: number, failedNames: string[]) => Promise<void> | void;
}

type DangerConfirmTarget =
  | { mode: 'batch' }
  | { mode: 'single'; itemSeq: string; itemName: string }
  | null;

type DurCheckMode = 'candidates' | 'active-only';

/**
 * 다건 처방전 DUR 일괄 사전 체크 및 등록 연동 모달.
 * 통합 검색으로 최대 20개 품목을 담아 기존 활성 약물·신규 약물 간 충돌과 프로필 맞춤 경고를 일괄 점검하거나,
 * 현재 복용 중인 등록 약물만으로 단독 DUR 점검을 실행한다.
 */
export function PrescriptionDurCheckModal({
  open,
  onOpenChange,
  profileId,
  canEdit,
  activeMedications = [],
  onSelectDrugForRegistration,
  onBatchRegistered,
}: PrescriptionDurCheckModalProps) {
  const includeActiveCheckboxId = useId();
  const groupInputId = useId();

  const [candidates, setCandidates] = useState<DrugSearchItem[]>([]);
  const [includeActiveMedications, setIncludeActiveMedications] = useState(true);
  const [prescriptionGroupName, setPrescriptionGroupName] = useState('');
  const [result, setResult] = useState<DurCheckResponse | null>(null);
  const [resultMode, setResultMode] = useState<DurCheckMode>('candidates');
  const [pendingMode, setPendingMode] = useState<DurCheckMode>('candidates');
  const [limitError, setLimitError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dangerConfirmTarget, setDangerConfirmTarget] = useState<DangerConfirmTarget>(null);
  const [registeredItemSeqs, setRegisteredItemSeqs] = useState<string[]>([]);
  const [loadingDetailSeq, setLoadingDetailSeq] = useState<string | null>(null);
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  const candidateBySeq = useMemo(() => {
    const map = new Map<string, DrugSearchItem>();
    for (const candidate of candidates) {
      map.set(candidate.itemSeq, candidate);
    }
    return map;
  }, [candidates]);

  const activeCheckableMedications = useMemo(() => {
    const seen = new Set<string>();
    const list: { itemSeq: string; itemImageUrl: string | null }[] = [];
    for (const med of activeMedications) {
      const seq = med.drugInfo?.itemSeq?.trim();
      if (!seq || seen.has(seq)) {
        continue;
      }
      seen.add(seq);
      list.push({
        itemSeq: seq,
        itemImageUrl: med.drugInfo?.itemImageUrl ?? null,
      });
      if (list.length >= MAX_DUR_CHECK_ITEMS) {
        break;
      }
    }
    return list;
  }, [activeMedications]);

  const activeImageBySeq = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const item of activeCheckableMedications) {
      map.set(item.itemSeq, item.itemImageUrl);
    }
    return map;
  }, [activeCheckableMedications]);

  const registeredSet = useMemo(() => new Set(registeredItemSeqs), [registeredItemSeqs]);

  const checkMutation = useMutation({
    mutationFn: async (mode: DurCheckMode = 'candidates') => {
      if (profileId === null) {
        throw new Error('프로필을 먼저 선택해 주세요.');
      }
      const offlineMessage = assertOnlineForUnsupportedAction('DUR 안전 점검');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      setPendingMode(mode);
      const itemSeqs =
        mode === 'active-only'
          ? activeCheckableMedications.map((m) => m.itemSeq)
          : candidates.map((c) => c.itemSeq);
      return medicationService.checkMedicationsDur(profileId, {
        itemSeqs,
        includeActiveMedications: mode === 'active-only' ? true : includeActiveMedications,
      });
    },
    onSuccess: (data, mode) => {
      setActionError(null);
      setDangerConfirmTarget(null);
      setRegisteredItemSeqs([]);
      setResultMode(mode ?? 'candidates');
      setResult(data);
    },
    onError: (error) => {
      setActionError(
        getOfflineWriteErrorMessage(error, 'DUR 안전 점검', 'DUR 일괄 사전 점검에 실패했습니다.'),
      );
    },
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setLimitError(null);
      setActionError(null);
      setDangerConfirmTarget(null);
      setPrescriptionGroupName('');
    }
    onOpenChange(nextOpen);
  };

  const resetResultState = () => {
    setResult(null);
    setDangerConfirmTarget(null);
    setRegisteredItemSeqs([]);
    setActionError(null);
  };

  const handleAddCandidate = (item: DrugSearchItem) => {
    if (candidateBySeq.has(item.itemSeq)) {
      return;
    }
    if (candidates.length >= MAX_DUR_CHECK_ITEMS) {
      setLimitError(`처방전 DUR 사전 점검은 최대 ${MAX_DUR_CHECK_ITEMS}개 품목까지 담을 수 있습니다.`);
      return;
    }
    setLimitError(null);
    resetResultState();
    setCandidates((prev) => [...prev, item]);
  };

  const handleRemoveCandidate = (itemSeq: string) => {
    setLimitError(null);
    resetResultState();
    setCandidates((prev) => prev.filter((item) => item.itemSeq !== itemSeq));
  };

  const executeSingleRegistration = async (itemSeq: string) => {
    if (!canEdit || profileId === null) {
      return;
    }
    const offlineMessage = assertOnlineForUnsupportedAction('의약품 상세 조회 및 등록');
    if (offlineMessage) {
      setDangerConfirmTarget(null);
      setActionError(offlineMessage);
      return;
    }
    setActionError(null);
    setDangerConfirmTarget(null);
    setLoadingDetailSeq(itemSeq);
    try {
      const detail = await drugService.getDrugDetail(itemSeq, profileId);
      handleClose(false);
      onSelectDrugForRegistration(detail);
    } catch (error) {
      setActionError(
        getOfflineWriteErrorMessage(
          error,
          '의약품 상세 조회',
          '등록할 의약품 상세 정보를 불러오지 못했습니다.',
        ),
      );
    } finally {
      setLoadingDetailSeq(null);
    }
  };

  const executeBatchRegistration = async () => {
    if (!canEdit || profileId === null || !result) {
      return;
    }
    const targets = (result.items ?? []).filter((item) => !registeredSet.has(item.itemSeq));
    if (targets.length === 0) {
      return;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('처방 약물 일괄 등록');
    if (offlineMessage) {
      setDangerConfirmTarget(null);
      setActionError(offlineMessage);
      return;
    }

    setActionError(null);
    setDangerConfirmTarget(null);
    setBatchSubmitting(true);

    const trimmedGroupName = prescriptionGroupName.trim();
    const succeeded: string[] = [];
    const failedNames: string[] = [];
    let firstFailureError: unknown = null;

    for (const item of targets) {
      try {
        await medicationService.createMedication(profileId, {
          itemSeq: item.itemSeq,
          displayName: item.itemName,
          ...(trimmedGroupName ? { groupName: trimmedGroupName } : {}),
          dosageAmount: 1,
          dosageUnit: DosageUnit.TABLET,
        });
        succeeded.push(item.itemSeq);
      } catch (error) {
        if (firstFailureError === null) {
          firstFailureError = error;
        }
        failedNames.push(item.itemName);
      }
    }

    setBatchSubmitting(false);

    if (succeeded.length > 0) {
      setRegisteredItemSeqs((prev) => Array.from(new Set([...prev, ...succeeded])));
      await onBatchRegistered(succeeded.length, failedNames);
    }

    if (failedNames.length > 0) {
      setActionError(
        getOfflineWriteErrorMessage(
          firstFailureError,
          '처방 약물 일괄 등록',
          `일부 약물(${failedNames.join(', ')}) 등록에 실패했습니다.`,
        ),
      );
    } else if (succeeded.length > 0) {
      handleClose(false);
    }
  };

  const handleRequestSingleRegister = (item: DurCheckDrugItem) => {
    if (!canEdit) {
      return;
    }
    if (result?.hasDangerWarning) {
      setDangerConfirmTarget({ mode: 'single', itemSeq: item.itemSeq, itemName: item.itemName });
      return;
    }
    void executeSingleRegistration(item.itemSeq);
  };

  const handleRequestBatchRegister = () => {
    if (!canEdit || !result) {
      return;
    }
    if (result.hasDangerWarning) {
      setDangerConfirmTarget({ mode: 'batch' });
      return;
    }
    void executeBatchRegistration();
  };

  const dangerCancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (dangerConfirmTarget) {
      dangerCancelButtonRef.current?.focus();
    }
  }, [dangerConfirmTarget]);

  const unregisteredItems = result
    ? (result.items ?? []).filter((item) => !registeredSet.has(item.itemSeq))
    : [];

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="처방전 DUR 일괄 사전 점검"
      description="처방받은 약물을 최대 20건까지 담아 상호 충돌과 현재 복용 약물과의 병용금기·효능군중복을 미리 확인하세요."
      dismissible={!checkMutation.isPending && !batchSubmitting}
      className="max-w-3xl"
    >
      <div className="space-y-5">
        {open && (
          <>
            <OfflineNotice actionLabel="처방전 DUR 점검 및 일괄 등록" />

            <Dialog
              open={open && checkMutation.isPending}
              onOpenChange={(nextOpen) => {
                if (!nextOpen && !checkMutation.isPending) {
                  checkMutation.reset();
                }
              }}
              title="DUR 안전 점검 진행 중"
              description={
                pendingMode === 'active-only'
                  ? `현재 복용 중인 약물 ${activeCheckableMedications.length}건의 중복·병용·연령·임부 안전 정보를 확인하고 있습니다. 잠시만 기다려 주세요.`
                  : `선택한 처방 약물 ${candidates.length}건의 중복·병용·연령·임부 안전 정보를 확인하고 있습니다. 잠시만 기다려 주세요.`
              }
              dismissible={false}
              hideCloseButton
              className="max-w-sm"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Loader2
                    className="h-5 w-5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-muted-foreground">
                    식약처 DUR 및 프로필 안전 기준을 대조하는 중입니다...
                  </span>
                </div>
                <progress
                  aria-label="DUR 안전 점검 진행률"
                  className="h-2 w-full overflow-hidden rounded-full accent-primary"
                />
              </div>
            </Dialog>

            <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">
              1. 점검 대상 의약품 선택 ({candidates.length} / {MAX_DUR_CHECK_ITEMS})
            </h3>
            {candidates.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCandidates([]);
                  setLimitError(null);
                  resetResultState();
                }}
              >
                선택 비우기
              </Button>
            )}
          </div>

          <DrugSearchPanel
            active={open}
            listMaxHeightClass="max-h-52"
            renderItemAction={(item) => {
              const isAdded = candidateBySeq.has(item.itemSeq);
              return isAdded ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleRemoveCandidate(item.itemSeq)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  해제
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddCandidate(item)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  담기
                </Button>
              );
            }}
          />

          {limitError && (
            <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-danger-fg">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{limitError}</span>
            </p>
          )}

          {candidates.length > 0 && (
            <div className="space-y-2 border-t border-border-subtle pt-3">
              <p className="text-xs font-semibold text-foreground">담긴 점검 목록</p>
              <ul className="flex flex-wrap gap-2.5">
                {candidates.map((candidate) => (
                  <li
                    key={candidate.itemSeq}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-surface py-1 pr-2 pl-3 text-xs font-medium text-foreground"
                  >
                    <span className="min-w-0 max-w-52 truncate">{candidate.itemName}</span>
                    <button
                      type="button"
                      aria-label={`${candidate.itemName} 목록에서 제거`}
                      onClick={() => handleRemoveCandidate(candidate.itemSeq)}
                      className="touch-target-expand inline-flex h-6 w-6 min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] hover:bg-subtle hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-border-subtle pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <label
              htmlFor={includeActiveCheckboxId}
              className="inline-flex min-h-10 min-w-0 cursor-pointer items-center gap-2 text-xs font-medium text-foreground"
            >
              <input
                id={includeActiveCheckboxId}
                type="checkbox"
                checked={includeActiveMedications}
                onChange={(e) => {
                  setIncludeActiveMedications(e.target.checked);
                  resetResultState();
                }}
                className="h-4 w-4 shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              <span>현재 프로필의 활성 복용 약물과도 교차 점검</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {candidates.length === 0 && activeCheckableMedications.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={checkMutation.isPending || profileId === null}
                  onClick={() => checkMutation.mutate('active-only')}
                >
                  <ShieldCheck className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                  {checkMutation.isPending && pendingMode === 'active-only'
                    ? '점검 중...'
                    : `현재 복용 중인 약물끼리 DUR 점검 (${activeCheckableMedications.length}건)`}
                </Button>
              )}

              <Button
                type="button"
                disabled={candidates.length === 0 || checkMutation.isPending || profileId === null}
                onClick={() => checkMutation.mutate('candidates')}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {checkMutation.isPending && pendingMode === 'candidates'
                  ? '점검 중...'
                  : 'DUR 안전 점검 실행'}
              </Button>
            </div>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{actionError}</span>
          </div>
        )}

        {result && (
          <section aria-label="DUR 일괄 점검 결과" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">2. 일괄 안전 점검 결과</h3>
                <Badge
                  variant={
                    result.hasDangerWarning
                      ? 'danger'
                      : result.hasWarning
                        ? 'warning'
                        : 'taken'
                  }
                >
                  {result.hasDangerWarning
                    ? '금기 경고 감지'
                    : result.hasWarning
                      ? '주의 사항 감지'
                      : '금기·주의 미감지'}
                </Badge>
              </div>
              <span className="text-xs text-muted-foreground">
                점검 품목 {result.checkedCount}건 · 기존 복용 약물 {result.activeMedicationCount}건 대조
              </span>
            </div>

            {resultMode === 'active-only' && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-sage-border bg-sage px-3.5 py-2.5 text-xs font-semibold text-sage-foreground"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                <span>현재 복용 중인 약물 {result.checkedCount}건의 DUR 안전 점검 결과입니다</span>
              </div>
            )}

            <ConsultationNoticeBanner
              notice={result.consultationNotice}
              hasDangerWarning={result.hasDangerWarning}
              hasWarning={result.hasWarning}
            />

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                교차 충돌 요약 ({(result.conflicts ?? []).length}건)
              </h4>
              {(result.conflicts ?? []).length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-3.5 py-2.5 text-xs font-medium text-taken-fg">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>병용금기 또는 효능군 중복 교차 충돌이 감지되지 않았습니다.</span>
                </div>
              ) : (
                <ul className="space-y-2">
                  {(result.conflicts ?? []).map((conflict, idx) => {
                    const meta = SEVERITY_META[conflict.severity] ?? SEVERITY_META.WARNING;
                    const Icon = meta.Icon;
                    const conflictLabel = WARNING_TYPE_LABELS[conflict.type] ?? conflict.type;

                    return (
                      <li
                        key={`${conflict.type}-${conflict.sourceItemSeq}-${conflict.targetItemSeq}-${idx}`}
                        className={`space-y-1.5 rounded-xl border px-3.5 py-3 text-xs ${meta.cardClass}`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            [{meta.label}] {conflictLabel}
                          </span>
                          <span className="rounded-md border border-current/25 px-1.5 py-0.5 text-[11px] font-medium">
                            {conflict.existingMedication
                              ? '기존 복용 약물과 충돌'
                              : '동시 점검 약물 간 충돌'}
                          </span>
                        </div>
                        <p className="font-semibold">
                          {conflict.sourceItemName} ↔ {conflict.targetItemName}
                        </p>
                        <p className="leading-relaxed">{conflict.message}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                약품별 상세 경고 ({(result.items ?? []).length}건)
              </h4>
              <div className="space-y-2.5">
                {(result.items ?? []).map((item) => {
                  const candidate = candidateBySeq.get(item.itemSeq);
                  const imageUrl =
                    candidate?.itemImageUrl ?? activeImageBySeq.get(item.itemSeq) ?? null;
                  const isRegistered =
                    resultMode === 'active-only' || registeredSet.has(item.itemSeq);
                  const itemWarnings = item.warnings ?? [];

                  return (
                    <div
                      key={item.itemSeq}
                      className="space-y-2.5 rounded-xl border border-border-subtle bg-surface p-3.5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <MedicationImage
                            src={imageUrl}
                            alt={item.itemName}
                            className="h-12 w-16 shrink-0 rounded-lg border border-border-subtle object-cover"
                            fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-sage text-icon-on-sage"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold text-foreground">{item.itemName}</p>
                              {item.etcOtcName && <Badge variant="outline">{item.etcOtcName}</Badge>}
                              {resultMode === 'active-only' ? (
                                <Badge variant="outline">현재 복용 중</Badge>
                              ) : (
                                isRegistered && <Badge variant="taken">등록 완료</Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">품목코드 {item.itemSeq}</p>
                          </div>
                        </div>

                        {canEdit && !isRegistered && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={loadingDetailSeq === item.itemSeq || batchSubmitting}
                            onClick={() => handleRequestSingleRegister(item)}
                          >
                            {loadingDetailSeq === item.itemSeq ? '불러오는 중...' : '상세 설정 등록'}
                          </Button>
                        )}
                      </div>

                      {itemWarnings.length > 0 ? (
                        <WarningBadges warnings={itemWarnings} showDetails />
                      ) : (
                        <Badge variant="taken">감지된 DUR·프로필 경고 없음</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {resultMode === 'candidates' && dangerConfirmTarget && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-danger-border bg-danger-bg p-4 text-sm text-danger-fg"
              >
                <div className="flex items-start gap-2 font-bold">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">
                    금기(DANGER) 경고가 포함된 의약품이 있습니다.{' '}
                    {dangerConfirmTarget.mode === 'batch'
                      ? '미등록 처방 약물 일괄 등록을'
                      : `'${dangerConfirmTarget.itemName}' 등록을`}{' '}
                    진행하기 전에 담당 의사·약사 상담 여부를 다시 한번 확인해 주세요.
                  </span>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    ref={dangerCancelButtonRef}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDangerConfirmTarget(null)}
                  >
                    취소
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      if (dangerConfirmTarget.mode === 'batch') {
                        void executeBatchRegistration();
                      } else {
                        void executeSingleRegistration(dangerConfirmTarget.itemSeq);
                      }
                    }}
                  >
                    위험 인지 후 등록 계속
                  </Button>
                </div>
              </div>
            )}

            {resultMode === 'candidates' && canEdit && unregisteredItems.length > 0 && (
              <div className="space-y-1.5 border-t border-border-subtle pt-3">
                <Label htmlFor={groupInputId}>처방 그룹명 (선택)</Label>
                <Input
                  id={groupInputId}
                  maxLength={MAX_GROUP_NAME_LENGTH}
                  value={prescriptionGroupName}
                  onChange={(event) => setPrescriptionGroupName(event.target.value)}
                  placeholder="예: 감기약 처방, 비염약 (일괄 등록 약물에 공통 적용, 최대 50자)"
                />
              </div>
            )}

            {resultMode === 'candidates' && (
              <div className="flex flex-col gap-3 border-t border-border-subtle pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                {!canEdit ? (
                  <p className="min-w-0 flex-1 text-xs text-muted-foreground break-words">
                    열람 전용(VIEWER) 권한에서는 사전 점검만 가능하며, 약물 등록은 편집 권한이 있는
                    보호자만 진행할 수 있습니다.
                  </p>
                ) : (
                  <span className="min-w-0 flex-1 text-xs text-muted-foreground break-words">
                    일괄 등록 시 기본 1회 1정으로 등록되며, 이후 수정 화면에서 복용량·수량을 변경할 수
                    있습니다.
                  </span>
                )}

                {canEdit && unregisteredItems.length > 0 && (
                  <Button
                    type="button"
                    disabled={batchSubmitting || loadingDetailSeq !== null}
                    onClick={handleRequestBatchRegister}
                  >
                    {batchSubmitting
                      ? '일괄 등록 중...'
                      : `미등록 ${unregisteredItems.length}개 약물 일괄 등록`}
                  </Button>
                )}
              </div>
            )}
          </section>
        )}
          </>
        )}
      </div>
    </Dialog>
  );
}
