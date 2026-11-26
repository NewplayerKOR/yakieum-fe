import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileUp,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { ConsultationNoticeBanner } from '@/components/medications/ConsultationNoticeBanner';
import { WarningBadges } from '@/components/medications/WarningBadges';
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
import type { DrugSearchItem } from '@/services/drug.service';
import { getLocalDateString } from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import {
  DOSAGE_UNIT_LABELS,
  MAX_GROUP_NAME_LENGTH,
  isExternalMedication,
  sanitizeOcrMedicationName,
  validateOcrImageFile,
  type DurCheckResponse,
  type PrescriptionOcrDraftResponse,
} from '@/services/medication.service';
import * as scheduleService from '@/services/schedule.service';
import { ALL_DAYS_OF_WEEK, TIME_SLOT_LABELS } from '@/services/schedule.service';
import { DosageUnit, MealTiming, ScheduleType, TimeSlot } from '@/types/enums';

interface PrescriptionOcrModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number;
  onRegistered: (summary: {
    medicationCount: number;
    scheduleCount: number;
    failedNames: string[];
  }) => void | Promise<void>;
}

interface EditableOcrDraftItem {
  key: string;
  selected: boolean;
  displayName: string;
  itemSeq: string | null;
  matchedItemName: string | null;
  matchedEtcOtcName: string | null;
  dosageAmount: string;
  dosageUnit: DosageUnit;
  durationDays: string;
  suggestedTimeSlots: TimeSlot[];
  confidence: number;
  rawMedicationName: string;
}

const TIME_SLOT_OPTIONS: readonly TimeSlot[] = [
  TimeSlot.MORNING,
  TimeSlot.LUNCH,
  TimeSlot.DINNER,
  TimeSlot.BEDTIME,
];

interface ItemRematchState {
  loading: boolean;
  keyword: string;
  results: DrugSearchItem[];
  error: string | null;
  searched: boolean;
}

function toEditableItems(response: PrescriptionOcrDraftResponse): EditableOcrDraftItem[] {
  return response.items.map((item, index) => {
    const sanitizedName = sanitizeOcrMedicationName(item.rawMedicationName);
    return {
      key: `${index}-${item.rawMedicationName}`,
      selected: true,
      displayName: item.matchedDrug?.itemName || sanitizedName || item.rawMedicationName,
      itemSeq: item.matchedDrug?.itemSeq ?? null,
      matchedItemName: item.matchedDrug?.itemName ?? null,
      matchedEtcOtcName: item.matchedDrug?.etcOtcName ?? null,
      dosageAmount: String(item.dosageAmount ?? 1),
      dosageUnit: item.dosageUnit ?? DosageUnit.TABLET,
      durationDays: item.durationDays ? String(item.durationDays) : '',
      suggestedTimeSlots: Array.isArray(item.suggestedTimeSlots) ? [...item.suggestedTimeSlots] : [],
      confidence: item.confidence,
      rawMedicationName: item.rawMedicationName,
    };
  });
}

/**
 * 처방전·약봉투 이미지 업로드 → OCR 추출·식약처 매칭·DUR 점검 초안 검토/수정 → 약물·스케줄 일괄 등록 모달.
 */
export function PrescriptionOcrModal({
  open,
  onOpenChange,
  profileId,
  onRegistered,
}: PrescriptionOcrModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [draftResponse, setDraftResponse] = useState<PrescriptionOcrDraftResponse | null>(null);
  const [durCheckState, setDurCheckState] = useState<DurCheckResponse | null>(null);
  const [isRecheckingDur, setIsRecheckingDur] = useState(false);
  const [durRecheckError, setDurRecheckError] = useState<string | null>(null);
  const [rematchByKey, setRematchByKey] = useState<Record<string, ItemRematchState>>({});
  const [draftItems, setDraftItems] = useState<EditableOcrDraftItem[]>([]);
  const [groupName, setGroupName] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [dangerConfirmOpen, setDangerConfirmOpen] = useState(false);

  const ocrMutation = useMutation({
    mutationFn: async (file: File) => {
      const offlineMessage = assertOnlineForUnsupportedAction('처방전·약봉투 OCR 분석');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return medicationService.createPrescriptionOcrDraft(profileId, file);
    },
    onSuccess: (response) => {
      setFileError(null);
      setSaveError(null);
      setDurRecheckError(null);
      setDangerConfirmOpen(false);
      setRematchByKey({});
      setDraftResponse(response);
      setDurCheckState(response.durCheck);
      setDraftItems(toEditableItems(response));
    },
    onError: (error) => {
      setFileError(
        getOfflineWriteErrorMessage(
          error,
          '처방전·약봉투 OCR 분석',
          '처방전·약봉투 이미지를 분석하지 못했습니다.',
        ),
      );
    },
  });

  const resetModalState = () => {
    setSelectedFile(null);
    setFileError(null);
    setDraftResponse(null);
    setDurCheckState(null);
    setIsRecheckingDur(false);
    setDurRecheckError(null);
    setDangerConfirmOpen(false);
    setRematchByKey({});
    setDraftItems([]);
    setGroupName('');
    setSaveError(null);
    setIsSaving(false);
    ocrMutation.reset();
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && (ocrMutation.isPending || isSaving)) {
      return;
    }
    if (!nextOpen) {
      resetModalState();
    }
    onOpenChange(nextOpen);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationError = validateOcrImageFile(file);
    if (validationError) {
      setSelectedFile(null);
      setFileError(validationError);
      return;
    }
    setSelectedFile(file);
  };

  const handleAnalyze = () => {
    if (!selectedFile) {
      setFileError('분석할 처방전 또는 약봉투 이미지를 선택해 주세요.');
      return;
    }
    const validationError = validateOcrImageFile(selectedFile);
    if (validationError) {
      setFileError(validationError);
      return;
    }
    setFileError(null);
    ocrMutation.mutate(selectedFile);
  };

  const updateItem = (
    key: string,
    updater: (prev: EditableOcrDraftItem) => EditableOcrDraftItem,
  ) => {
    setDraftItems((prev) => prev.map((item) => (item.key === key ? updater(item) : item)));
  };

  const toggleItemSlot = (key: string, slot: TimeSlot) => {
    updateItem(key, (item) => ({
      ...item,
      suggestedTimeSlots: item.suggestedTimeSlots.includes(slot)
        ? item.suggestedTimeSlots.filter((s) => s !== slot)
        : [...item.suggestedTimeSlots, slot],
    }));
  };

  const handleRematchSearch = async (item: EditableOcrDraftItem) => {
    const keyword =
      sanitizeOcrMedicationName(item.displayName) || sanitizeOcrMedicationName(item.rawMedicationName);
    if (!keyword) {
      setRematchByKey((prev) => ({
        ...prev,
        [item.key]: {
          loading: false,
          keyword: '',
          results: [],
          error: '검색할 약물명을 입력해 주세요.',
          searched: true,
        },
      }));
      return;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('식약처 의약품 재검색');
    if (offlineMessage) {
      setRematchByKey((prev) => ({
        ...prev,
        [item.key]: {
          loading: false,
          keyword,
          results: [],
          error: offlineMessage,
          searched: true,
        },
      }));
      return;
    }

    setRematchByKey((prev) => ({
      ...prev,
      [item.key]: {
        loading: true,
        keyword,
        results: [],
        error: null,
        searched: false,
      },
    }));

    try {
      const page = await drugService.searchDrugs(keyword, 0, 5);
      setRematchByKey((prev) => ({
        ...prev,
        [item.key]: {
          loading: false,
          keyword,
          results: page.content,
          error: null,
          searched: true,
        },
      }));
    } catch (error) {
      setRematchByKey((prev) => ({
        ...prev,
        [item.key]: {
          loading: false,
          keyword,
          results: [],
          error: getOfflineWriteErrorMessage(
            error,
            '식약처 의약품 재검색',
            '식약처 의약품을 조회하지 못했습니다.',
          ),
          searched: true,
        },
      }));
    }
  };

  const runDurRecheckForItems = async (itemsToCheck: EditableOcrDraftItem[]) => {
    const matchedSeqs = Array.from(
      new Set(
        itemsToCheck
          .filter((item) => item.selected)
          .map((item) => item.itemSeq?.trim() ?? '')
          .filter((seq) => seq.length > 0),
      ),
    );
    if (matchedSeqs.length === 0) {
      setDurCheckState(null);
      setDurRecheckError(null);
      return;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('DUR 사전 점검 갱신');
    if (offlineMessage) {
      setDurRecheckError(offlineMessage);
      return;
    }

    setIsRecheckingDur(true);
    setDurRecheckError(null);
    try {
      const updatedDur = await medicationService.checkMedicationsDur(profileId, {
        itemSeqs: matchedSeqs,
        includeActiveMedications: true,
      });
      setDurCheckState(updatedDur);
    } catch (error) {
      setDurRecheckError(
        getOfflineWriteErrorMessage(
          error,
          'DUR 사전 점검 갱신',
          '선택한 의약품으로 DUR 경고를 다시 점검하지 못했습니다.',
        ),
      );
    } finally {
      setIsRecheckingDur(false);
    }
  };

  const handleSelectRematchDrug = async (key: string, drug: DrugSearchItem) => {
    const nextItems = draftItems.map((item) =>
      item.key === key
        ? {
            ...item,
            itemSeq: drug.itemSeq,
            matchedItemName: drug.itemName,
            matchedEtcOtcName: drug.etcOtcName,
            displayName: drug.itemName,
          }
        : item,
    );
    setDraftItems(nextItems);
    setRematchByKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    await runDurRecheckForItems(nextItems);
  };

  const validateSelectedItemsBeforeSave = (): EditableOcrDraftItem[] | null => {
    setSaveError(null);
    const chosen = draftItems.filter((item) => item.selected);
    if (chosen.length === 0) {
      setSaveError('등록할 약물을 1개 이상 선택해 주세요.');
      return null;
    }

    const offlineMessage = assertOnlineForUnsupportedAction('OCR 약물 일괄 등록');
    if (offlineMessage) {
      setSaveError(offlineMessage);
      return null;
    }

    for (const item of chosen) {
      if (!item.displayName.trim()) {
        setSaveError('선택한 약물의 표시명을 입력해 주세요.');
        return null;
      }
      const dosage = Number(item.dosageAmount);
      if (!Number.isFinite(dosage) || dosage <= 0) {
        setSaveError(`'${item.displayName}'의 1회 복용량은 0보다 커야 합니다.`);
        return null;
      }
    }

    return chosen;
  };

  const executeSaveSelected = async (chosenArg?: EditableOcrDraftItem[]) => {
    const chosen = chosenArg ?? validateSelectedItemsBeforeSave();
    if (!chosen) {
      return;
    }

    setDangerConfirmOpen(false);
    setIsSaving(true);
    const todayDate = getLocalDateString();
    const trimmedGroup = groupName.trim() || null;
    let medicationCount = 0;
    const failedNames: string[] = [];
    const schedulesToCreate: scheduleService.CreateScheduleRequest[] = [];

    try {
      for (const item of chosen) {
        const dosageAmount = Number(item.dosageAmount);
        const durationDays = Number(item.durationDays);
        const slotCount = item.suggestedTimeSlots.length;
        const computedTotal =
          Number.isInteger(durationDays) && durationDays > 0 && slotCount > 0
            ? dosageAmount * slotCount * durationDays
            : null;

        try {
          const created = await medicationService.createMedication(profileId, {
            itemSeq: item.itemSeq,
            displayName: item.displayName.trim(),
            groupName: trimmedGroup,
            dosageAmount,
            dosageUnit: item.dosageUnit,
            totalQuantity: computedTotal,
            remainingQuantity: computedTotal,
          });
          medicationCount += 1;

          const itemMealTiming = isExternalMedication({
            dosageUnit: item.dosageUnit,
            displayName: item.displayName,
            itemName: item.matchedItemName,
            groupName: trimmedGroup,
          })
            ? MealTiming.ANYTIME
            : MealTiming.AFTER_MEAL;

          for (const slot of item.suggestedTimeSlots) {
            schedulesToCreate.push({
              medicationId: created.medicationId,
              scheduleType: ScheduleType.TIME_SLOT,
              timeSlot: slot,
              mealTiming: itemMealTiming,
              daysOfWeek: ALL_DAYS_OF_WEEK,
              startDate: todayDate,
              alarmEnabled: true,
            });
          }
        } catch {
          failedNames.push(item.displayName.trim() || item.rawMedicationName);
        }
      }

      let scheduleCount = 0;
      if (schedulesToCreate.length > 0) {
        const cappedSchedules = schedulesToCreate.slice(0, scheduleService.MAX_BATCH_SCHEDULES);
        const batchResult = await scheduleService.createSchedulesBatch(profileId, {
          schedules: cappedSchedules,
        });
        scheduleCount = batchResult.createdCount;
      }

      await onRegistered({ medicationCount, scheduleCount, failedNames });
      resetModalState();
      onOpenChange(false);
    } catch (error) {
      setSaveError(
        getOfflineWriteErrorMessage(
          error,
          'OCR 약물·스케줄 일괄 등록',
          '추출된 약물과 스케줄을 저장하는 중 오류가 발생했습니다.',
        ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestSaveSelected = () => {
    const chosen = validateSelectedItemsBeforeSave();
    if (!chosen) {
      return;
    }
    const hasSelectedMatched = chosen.some((item) => Boolean(item.itemSeq?.trim()));
    if (durCheckState?.hasDangerWarning && hasSelectedMatched) {
      setDangerConfirmOpen(true);
      return;
    }
    void executeSaveSelected(chosen);
  };

  const matchedItemCount = draftItems.filter((item) => Boolean(item.itemSeq?.trim())).length;
  const unmatchedItemCount = draftItems.length - matchedItemCount;
  const selectedMatchedSeqCount = new Set(
    draftItems
      .filter((item) => item.selected && Boolean(item.itemSeq?.trim()))
      .map((item) => item.itemSeq!.trim()),
  ).size;

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="처방전 · 약봉투 OCR 초안 등록"
      description="처방전이나 약봉투 사진(JPG/PNG/WEBP, 최대 10MB)을 분석해 약물과 복약 스케줄 초안을 자동으로 만듭니다."
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <OfflineNotice actionLabel="처방전·약봉투 OCR 분석 및 등록" />

        {!draftResponse ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-border bg-subtle/60 p-5 text-center">
              <Camera className="mx-auto h-8 w-8 text-icon-brand" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-foreground">
                처방전 또는 약봉투 이미지를 선택하세요
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                업로드된 이미지는 서버에 저장되지 않고 분석 직후 메모리에서 즉시 폐기됩니다.
              </p>

              <div className="mt-4 flex flex-col items-center gap-2">
                <Label htmlFor="ocr-prescription-file" className="sr-only">
                  처방전·약봉투 이미지 파일 선택
                </Label>
                <input
                  id="ocr-prescription-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="block w-full max-w-sm cursor-pointer rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-sage file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sage-foreground"
                />
                {selectedFile && (
                  <p className="text-xs font-medium text-primary">
                    선택됨: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)}MB)
                  </p>
                )}
              </div>
            </div>

            {fileError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{fileError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={ocrMutation.isPending}
                onClick={() => handleClose(false)}
              >
                취소
              </Button>
              <Button
                type="button"
                disabled={!selectedFile || ocrMutation.isPending}
                aria-busy={ocrMutation.isPending}
                onClick={handleAnalyze}
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                {ocrMutation.isPending ? 'OCR 분석 중...' : '처방전 분석 시작'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-taken-fg" aria-hidden="true" />
                <span className="font-semibold text-foreground">
                  {draftItems.length}건의 약물 초안을 추출했습니다. 내용을 확인·수정한 뒤 저장하세요.
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving}
                onClick={() => {
                  setDraftResponse(null);
                  setDurCheckState(null);
                  setDurRecheckError(null);
                  setDangerConfirmOpen(false);
                  setRematchByKey({});
                  setDraftItems([]);
                  setSaveError(null);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                다른 이미지 선택
              </Button>
            </div>

            <div className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-subtle/60 px-4 py-3 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-foreground">DUR 안전 점검 대상 요약</span>
                  <Badge variant="taken" className="px-2 py-0.5 text-xs">
                    식약처 매칭(점검 포함) {matchedItemCount}건
                  </Badge>
                  <Badge variant="pending" className="px-2 py-0.5 text-xs">
                    미매칭(수기 초안 · 점검 제외) {unmatchedItemCount}건
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  등록 포함 체크 또는 &lsquo;식약처 다시 찾기&rsquo; 변경 시 아래 버튼으로 선택된 매칭 약물의 DUR 경고를 최신화할 수 있습니다.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSaving || isRecheckingDur || selectedMatchedSeqCount === 0}
                aria-busy={isRecheckingDur}
                onClick={() => void runDurRecheckForItems(draftItems)}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-icon-on-sage" aria-hidden="true" />
                {isRecheckingDur ? 'DUR 재점검 중...' : '선택 약물 DUR 다시 점검'}
              </Button>
            </div>

            {isRecheckingDur && (
              <p role="status" className="text-xs font-medium text-primary">
                식약처 의약품 연결에 맞춰 DUR 안전 경고를 다시 점검하는 중입니다...
              </p>
            )}

            {durRecheckError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-2.5 text-xs font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{durRecheckError}</span>
              </div>
            )}

            {durCheckState && (
              <div className="space-y-2">
                <ConsultationNoticeBanner
                  notice={durCheckState.consultationNotice}
                  hasDangerWarning={durCheckState.hasDangerWarning}
                  hasWarning={
                    durCheckState.hasWarning || durCheckState.conflicts.length > 0
                  }
                />
                {durCheckState.conflicts.length > 0 && (
                  <div
                    role="alert"
                    className="space-y-1.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-fg"
                  >
                    <p className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      DUR 교차 충돌 {durCheckState.conflicts.length}건이 감지되었습니다.
                    </p>
                    <ul className="list-disc space-y-1 pl-5">
                      {durCheckState.conflicts.map((conflict, idx) => (
                        <li key={`${conflict.sourceItemSeq}-${conflict.targetItemSeq}-${idx}`}>
                          {conflict.sourceItemName} ↔ {conflict.targetItemName}: {conflict.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ocr-group-name">일괄 복용 그룹명 (선택)</Label>
              <Input
                id="ocr-group-name"
                maxLength={MAX_GROUP_NAME_LENGTH}
                placeholder="예: 내과 처방약, 감기약"
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
              />
            </div>

            {saveError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{saveError}</span>
              </div>
            )}

            {draftItems.length === 0 ? (
              <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-6 text-center text-sm text-muted-foreground">
                이미지에서 추출된 약물이 없습니다. 선명한 사진으로 다시 시도해 주세요.
              </p>
            ) : (
              <ul className="max-h-80 space-y-3 overflow-y-auto pr-1">
                {draftItems.map((item) => (
                  <li
                    key={item.key}
                    className="space-y-3 rounded-xl border border-border-subtle bg-surface p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-foreground">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(event) =>
                            updateItem(item.key, (prev) => ({
                              ...prev,
                              selected: event.target.checked,
                            }))
                          }
                          className="h-5 w-5 shrink-0 cursor-pointer"
                        />
                        <span>등록 포함</span>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          신뢰도 {Math.round(item.confidence * 100)}%
                        </Badge>
                        {item.matchedItemName ? (
                          <Badge variant="taken" className="px-2 py-0.5 text-xs">
                            식약처 매칭됨{item.matchedEtcOtcName ? ` · ${item.matchedEtcOtcName}` : ''}
                          </Badge>
                        ) : (
                          <Badge variant="pending" className="px-2 py-0.5 text-xs">
                            수기 등록 초안
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="space-y-1 sm:col-span-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label htmlFor={`ocr-name-${item.key}`}>약물 표시명</Label>
                          {!item.itemSeq && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isSaving || Boolean(rematchByKey[item.key]?.loading)}
                              aria-busy={Boolean(rematchByKey[item.key]?.loading)}
                              onClick={() => void handleRematchSearch(item)}
                            >
                              <Search className="h-3.5 w-3.5" aria-hidden="true" />
                              {rematchByKey[item.key]?.loading ? '검색 중...' : '식약처 다시 찾기'}
                            </Button>
                          )}
                        </div>
                        <Input
                          id={`ocr-name-${item.key}`}
                          value={item.displayName}
                          onChange={(event) =>
                            updateItem(item.key, (prev) => ({
                              ...prev,
                              displayName: event.target.value,
                            }))
                          }
                        />
                        {item.rawMedicationName.trim() !== item.displayName.trim() && (
                          <p className="text-xs text-caption break-words">
                            OCR 원본: {item.rawMedicationName}
                          </p>
                        )}
                        {rematchByKey[item.key] && (
                          <div className="mt-2 space-y-2 rounded-xl border border-border-subtle bg-subtle/70 p-3">
                            {rematchByKey[item.key].loading ? (
                              <p role="status" className="text-xs text-muted-foreground">
                                &apos;{rematchByKey[item.key].keyword}&apos; 키워드로 식약처 의약품을 찾는 중...
                              </p>
                            ) : rematchByKey[item.key].error ? (
                              <p role="alert" className="text-xs font-medium text-missed-fg">
                                {rematchByKey[item.key].error}
                              </p>
                            ) : rematchByKey[item.key].results.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                &apos;{rematchByKey[item.key].keyword}&apos; 검색 결과가 없습니다. 표시명을 핵심 품목명으로 줄여 다시 찾아보세요.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-foreground">
                                  식약처 검색 후보 (&apos;{rematchByKey[item.key].keyword}&apos;) — 연결할 의약품을 선택하세요
                                </p>
                                <ul className="space-y-1.5">
                                  {rematchByKey[item.key].results.map((candidate) => (
                                    <li
                                      key={candidate.itemSeq}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-foreground break-words">
                                          {candidate.itemName}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                          {candidate.entpName ?? '제조사 미상'}
                                          {candidate.etcOtcName ? ` · ${candidate.etcOtcName}` : ''}
                                        </p>
                                      </div>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        disabled={isSaving || isRecheckingDur}
                                        onClick={() => void handleSelectRematchDrug(item.key, candidate)}
                                      >
                                        연결
                                      </Button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <Label htmlFor={`ocr-dosage-${item.key}`}>1회 복용량</Label>
                        <Input
                          id={`ocr-dosage-${item.key}`}
                          type="number"
                          inputMode="decimal"
                          min="0.1"
                          step="0.5"
                          value={item.dosageAmount}
                          onChange={(event) =>
                            updateItem(item.key, (prev) => ({
                              ...prev,
                              dosageAmount: event.target.value,
                            }))
                          }
                        />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <Label htmlFor={`ocr-unit-${item.key}`}>복용 단위</Label>
                        <select
                          id={`ocr-unit-${item.key}`}
                          value={item.dosageUnit}
                          onChange={(event) =>
                            updateItem(item.key, (prev) => ({
                              ...prev,
                              dosageUnit: event.target.value as DosageUnit,
                            }))
                          }
                          className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {Object.entries(DOSAGE_UNIT_LABELS).map(([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor={`ocr-days-${item.key}`}>처방 일수 (선택)</Label>
                        <Input
                          id={`ocr-days-${item.key}`}
                          type="number"
                          inputMode="numeric"
                          min="1"
                          step="1"
                          placeholder="예: 3"
                          value={item.durationDays}
                          onChange={(event) =>
                            updateItem(item.key, (prev) => ({
                              ...prev,
                              durationDays: event.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-semibold text-muted-foreground">
                        추천 복용 시간대 (선택 시 스케줄 일괄 생성)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {TIME_SLOT_OPTIONS.map((slot) => {
                          const active = item.suggestedTimeSlots.includes(slot);
                          return (
                            <button
                              key={slot}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleItemSlot(item.key, slot)}
                              className={
                                active
                                  ? 'min-h-9 cursor-pointer rounded-full border border-primary bg-sage px-3 py-1 text-xs font-semibold text-sage-foreground'
                                  : 'min-h-9 cursor-pointer rounded-full border border-border bg-subtle px-3 py-1 text-xs text-muted-foreground'
                              }
                            >
                              {TIME_SLOT_LABELS[slot]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-border-subtle pt-2.5">
                      {!item.itemSeq ? (
                        <Badge variant="pending" className="px-2.5 py-1 text-xs">
                          식약처 미연결 — DUR 점검 제외 (&apos;식약처 다시 찾기&apos;로 연결 시 점검 가능)
                        </Badge>
                      ) : (
                        (() => {
                          const durItem = durCheckState?.items.find(
                            (d) => d.itemSeq === item.itemSeq,
                          );
                          const itemWarnings = durItem?.warnings ?? [];
                          const itemConflicts = (durCheckState?.conflicts ?? []).filter(
                            (c) =>
                              c.sourceItemSeq === item.itemSeq || c.targetItemSeq === item.itemSeq,
                          );

                          if (itemWarnings.length > 0) {
                            return <WarningBadges warnings={itemWarnings} showDetails />;
                          }
                          if (itemConflicts.length > 0) {
                            return (
                              <div className="space-y-1">
                                <Badge variant="warning" className="px-2.5 py-1 text-xs">
                                  DUR 교차 충돌 {itemConflicts.length}건 감지
                                </Badge>
                                <ul className="list-disc space-y-0.5 pl-4 text-xs text-warning-fg">
                                  {itemConflicts.map((conflict, idx) => (
                                    <li key={`${conflict.sourceItemSeq}-${conflict.targetItemSeq}-${idx}`}>
                                      {conflict.sourceItemName} ↔ {conflict.targetItemName}:{' '}
                                      {conflict.message}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          }
                          return (
                            <Badge variant="taken" className="px-2.5 py-1 text-xs">
                              DUR 금기·주의 없음
                            </Badge>
                          );
                        })()
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => handleClose(false)}
              >
                취소
              </Button>
              <Button
                type="button"
                disabled={isSaving || draftItems.every((item) => !item.selected)}
                aria-busy={isSaving}
                onClick={handleRequestSaveSelected}
              >
                {isSaving ? '저장 중...' : '선택 약물·스케줄 일괄 등록'}
              </Button>
            </div>
          </div>
        )}

        <Dialog
          open={dangerConfirmOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !isSaving) {
              setDangerConfirmOpen(false);
            }
          }}
          title="처방전 DUR 금기(위험) 경고 확인"
          description="금기(DANGER) 경고가 포함된 의약품이 있습니다. 등록 전 담당 의사·약사 상담 여부를 반드시 확인해 주세요."
        >
          <div className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-bold">
                  선택한 약물 중 임부금기·병용금기·특정연령대금기 등 위험(DANGER) 경고가 감지되었습니다.
                </p>
                <p className="text-xs leading-relaxed">
                  의사 또는 약사와 상담을 마친 처방인 경우에만 일괄 등록을 계속 진행하세요.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                autoFocus
                data-autofocus="true"
                disabled={isSaving}
                onClick={() => setDangerConfirmOpen(false)}
              >
                취소
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isSaving}
                aria-busy={isSaving}
                onClick={() => void executeSaveSelected()}
              >
                {isSaving ? '저장 중...' : '위험 인지 후 일괄 등록'}
              </Button>
            </div>
          </div>
        </Dialog>
      </div>
    </Dialog>
  );
}
