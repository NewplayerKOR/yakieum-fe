import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, X } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  ConsultationNoticeBanner,
  DEFAULT_CONSULTATION_NOTICE,
  WARNING_CONSULTATION_NOTICE,
} from '@/components/medications/ConsultationNoticeBanner';
import { WarningBadges, resolveWarningSeverity } from '@/components/medications/WarningBadges';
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
import type { DrugDetail } from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import {
  DOSAGE_UNIT_LABELS,
  MAX_GROUP_NAME_LENGTH,
  SUGGESTED_MEDICATION_GROUPS,
  type Medication,
} from '@/services/medication.service';
import { DosageUnit, WarningSeverity } from '@/types/enums';

const optionalNonNegativeNumber = z.preprocess((value) => {
  if (value === '' || value === null || value === undefined) {
    return undefined;
  }
  return Number(value);
}, z.number().min(0, '0 이상이어야 합니다.').optional());

const optionalBoundedInt = (min: number, max: number, label: string) =>
  z.preprocess((value) => {
    if (value === '' || value === null || value === undefined) {
      return undefined;
    }
    return Number(value);
  }, z.number().int(`${label}은 정수로 입력해 주세요.`).min(min, `${label}은 ${min} 이상이어야 합니다.`).max(max, `${label}은 ${max} 이하로 입력해 주세요.`).optional());

const medicationSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, '복용 약물 표시명을 입력해 주세요.')
    .max(100, '표시명은 100자 이하로 입력해 주세요.'),
  groupName: z
    .string()
    .max(MAX_GROUP_NAME_LENGTH, `그룹명은 ${MAX_GROUP_NAME_LENGTH}자 이하로 입력해 주세요.`)
    .optional(),
  dosageAmount: z.coerce.number().positive('1회 복용량은 0보다 커야 합니다.'),
  dosageUnit: z.enum([
    DosageUnit.TABLET,
    DosageUnit.CAPSULE,
    DosageUnit.PACKET,
    DosageUnit.ML,
    DosageUnit.DROP,
    DosageUnit.PUFF,
    DosageUnit.PATCH,
    DosageUnit.APPLY,
    DosageUnit.GRAM,
    DosageUnit.OTHER,
  ]),
  totalQuantity: optionalNonNegativeNumber,
  remainingQuantity: optionalNonNegativeNumber,
  instructionsMemo: z.string().max(500, '메모는 500자 이하로 입력해 주세요.').optional(),
  prn: z.boolean().default(false),
  minIntervalHours: optionalBoundedInt(1, 72, '최소 복용 간격'),
  maxDailyDoses: optionalBoundedInt(1, 24, '1일 최대 복용 횟수'),
});

type MedicationFormInput = z.input<typeof medicationSchema>;
type MedicationFormValues = z.output<typeof medicationSchema>;

interface MedicationFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number;
  selectedDrug?: DrugDetail | null;
  editingMedication?: Medication | null;
  onSaved: (medication: Medication, isNew: boolean) => void;
}

export function MedicationFormModal({
  open,
  onOpenChange,
  profileId,
  selectedDrug,
  editingMedication,
  onSaved,
}: MedicationFormModalProps) {
  const queryClient = useQueryClient();
  const datalistId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const groupsQuery = useQuery({
    queryKey: ['medications', profileId, 'groups'],
    queryFn: () => medicationService.getMedicationGroups(profileId, true),
    enabled: open && profileId > 0,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MedicationFormInput, unknown, MedicationFormValues>({
    resolver: zodResolver(medicationSchema),
    mode: 'onTouched',
    defaultValues: {
      displayName: '',
      groupName: '',
      dosageAmount: 1,
      dosageUnit: DosageUnit.TABLET,
      totalQuantity: '',
      remainingQuantity: '',
      instructionsMemo: '',
      prn: false,
      minIntervalHours: '',
      maxDailyDoses: '',
    },
  });

  const watchedGroupName = useWatch({ control, name: 'groupName' }) ?? '';
  const watchedPrn = useWatch({ control, name: 'prn' }) ?? false;

  const groupSuggestions = useMemo(() => {
    const existing = groupsQuery.data ?? [];
    return Array.from(new Set([...existing, ...SUGGESTED_MEDICATION_GROUPS]));
  }, [groupsQuery.data]);

  useEffect(() => {
    if (editingMedication) {
      reset({
        displayName: editingMedication.displayName,
        groupName: editingMedication.groupName ?? '',
        dosageAmount: editingMedication.dosageAmount,
        dosageUnit: editingMedication.dosageUnit,
        totalQuantity: editingMedication.totalQuantity ?? '',
        remainingQuantity: editingMedication.remainingQuantity ?? '',
        instructionsMemo: editingMedication.instructionsMemo ?? '',
        prn: Boolean(editingMedication.prn),
        minIntervalHours: editingMedication.minIntervalHours ?? '',
        maxDailyDoses: editingMedication.maxDailyDoses ?? '',
      });
    } else if (selectedDrug) {
      reset({
        displayName: selectedDrug.itemName,
        groupName: '',
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: '',
        remainingQuantity: '',
        instructionsMemo: '',
        prn: false,
        minIntervalHours: '',
        maxDailyDoses: '',
      });
    } else {
      reset({
        displayName: '',
        groupName: '',
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: '',
        remainingQuantity: '',
        instructionsMemo: '',
        prn: false,
        minIntervalHours: '',
        maxDailyDoses: '',
      });
    }
  }, [editingMedication, open, reset, selectedDrug]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setServerError(null);
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async (values: MedicationFormValues) => {
    setServerError(null);
    const actionLabel = editingMedication ? '복용 약물 수정' : '복용 약물 등록';
    const offlineMessage = assertOnlineForUnsupportedAction(actionLabel);
    if (offlineMessage) {
      setServerError(offlineMessage);
      return;
    }
    const trimmedGroupName = values.groupName?.trim() ?? '';
    try {
      if (editingMedication) {
        const updated = await medicationService.updateMedication(
          profileId,
          editingMedication.medicationId,
          {
            displayName: values.displayName,
            // API_SPEC 7.2: 수정(PATCH) 시 그룹 해제는 null/생략이 아닌 빈 문자열 ""을 전송해야 초기화됨
            groupName: trimmedGroupName,
            dosageAmount: values.dosageAmount,
            dosageUnit: values.dosageUnit,
            totalQuantity: values.totalQuantity ?? null,
            remainingQuantity: values.remainingQuantity ?? null,
            instructionsMemo: values.instructionsMemo?.trim()
              ? values.instructionsMemo.trim()
              : null,
            prn: values.prn,
            minIntervalHours: values.prn ? (values.minIntervalHours ?? null) : null,
            maxDailyDoses: values.prn ? (values.maxDailyDoses ?? null) : null,
          },
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['statistics', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['profiles'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
        ]);
        onSaved(updated, false);
      } else {
        const created = await medicationService.createMedication(profileId, {
          itemSeq: selectedDrug?.itemSeq ?? null,
          displayName: values.displayName,
          groupName: trimmedGroupName ? trimmedGroupName : null,
          dosageAmount: values.dosageAmount,
          dosageUnit: values.dosageUnit,
          totalQuantity: values.totalQuantity ?? null,
          remainingQuantity: values.remainingQuantity ?? null,
          instructionsMemo: values.instructionsMemo?.trim()
            ? values.instructionsMemo.trim()
            : null,
          prn: values.prn,
          minIntervalHours: values.prn ? (values.minIntervalHours ?? null) : null,
          maxDailyDoses: values.prn ? (values.maxDailyDoses ?? null) : null,
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['statistics', profileId] }),
          queryClient.invalidateQueries({ queryKey: ['profiles'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
        ]);
        onSaved(created, true);
      }
      handleDialogOpenChange(false);
    } catch (error) {
      setServerError(
        getOfflineWriteErrorMessage(
          error,
          editingMedication ? '복용 약물 수정' : '복용 약물 등록',
          '약물 저장에 실패했습니다.',
        ),
      );
    }
  };

  const activeWarnings = editingMedication?.warnings ?? selectedDrug?.warnings;
  const etcOtcName = editingMedication?.drugInfo?.etcOtcName ?? selectedDrug?.etcOtcName ?? null;
  const hasDanger = Boolean(
    activeWarnings?.some((warning) => resolveWarningSeverity(warning) === WarningSeverity.DANGER),
  );
  const hasAnyWarning = Boolean(activeWarnings && activeWarnings.length > 0);
  const consultationNotice =
    selectedDrug?.consultationNotice ??
    (hasAnyWarning ? WARNING_CONSULTATION_NOTICE : selectedDrug ? DEFAULT_CONSULTATION_NOTICE : null);

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={
        editingMedication
          ? '복용 약물 수정'
          : selectedDrug
            ? '검색 의약품 등록'
            : '수기 약물/영양제 등록'
      }
      description="1회 복용량, 단위 및 잔여 수량을 입력합니다."
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <OfflineNotice actionLabel={editingMedication ? '복용 약물 수정' : '복용 약물 등록'} />

        {etcOtcName && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{etcOtcName}</Badge>
            {selectedDrug?.itemSeq && (
              <span className="text-xs text-muted-foreground">품목코드 {selectedDrug.itemSeq}</span>
            )}
          </div>
        )}

        {activeWarnings && activeWarnings.length > 0 && (
          <WarningBadges warnings={activeWarnings} showDetails />
        )}

        <ConsultationNoticeBanner
          notice={consultationNotice}
          hasDangerWarning={hasDanger}
          hasWarning={hasAnyWarning}
        />

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="med-display-name">약물 표시명</Label>
          <Input
            id="med-display-name"
            autoFocus
            data-autofocus="true"
            placeholder="예: 해열진통제 (타이레놀 500mg)"
            aria-invalid={Boolean(errors.displayName)}
            aria-describedby={errors.displayName ? 'med-display-name-error' : undefined}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p id="med-display-name-error" className="text-sm font-medium text-missed-fg">
              {errors.displayName.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="med-group-name">복용 그룹명 (선택)</Label>
          <div className="flex items-center gap-2">
            <Input
              id="med-group-name"
              maxLength={MAX_GROUP_NAME_LENGTH}
              list={datalistId}
              placeholder="예: 비염약, 감기약, 고혈압약"
              aria-invalid={Boolean(errors.groupName)}
              aria-describedby={
                errors.groupName ? 'med-group-name-hint med-group-name-error' : 'med-group-name-hint'
              }
              {...register('groupName')}
            />
            {watchedGroupName.trim().length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="그룹명 비우기"
                onClick={() =>
                  setValue('groupName', '', { shouldDirty: true, shouldValidate: true })
                }
                className="shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                해제
              </Button>
            )}
          </div>
          <datalist id={datalistId}>
            {groupSuggestions.map((group) => (
              <option key={group} value={group} />
            ))}
          </datalist>
          {errors.groupName && (
            <p id="med-group-name-error" className="text-sm font-medium text-missed-fg">
              {errors.groupName.message}
            </p>
          )}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="복용 그룹 빠른 선택"
          >
            {groupSuggestions.map((group) => {
              const active = watchedGroupName.trim() === group;
              return (
                <button
                  key={group}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setValue('groupName', group, { shouldDirty: true, shouldValidate: true })
                  }
                  className={
                    active
                      ? 'touch-target-expand min-h-10 cursor-pointer rounded-full border border-primary bg-sage px-3 py-1.5 text-xs font-semibold text-sage-foreground transition-[color,background-color,transform] active:scale-[0.98] motion-reduce:active:scale-100 [@media(pointer:coarse)]:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                      : 'touch-target-expand min-h-10 cursor-pointer rounded-full border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-muted-foreground transition-[color,background-color,transform] hover:bg-surface hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100 [@media(pointer:coarse)]:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                  }
                >
                  {group}
                </button>
              );
            })}
          </div>
          <p id="med-group-name-hint" className="text-xs text-caption">
            최대 {MAX_GROUP_NAME_LENGTH}자까지 입력할 수 있으며, 비워서 저장하면 그룹이 해제됩니다.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="med-dosage-amount">1회 복용량</Label>
            <Input
              id="med-dosage-amount"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0.1"
              aria-invalid={Boolean(errors.dosageAmount)}
              aria-describedby={errors.dosageAmount ? 'med-dosage-amount-error' : undefined}
              {...register('dosageAmount')}
            />
            {errors.dosageAmount && (
              <p id="med-dosage-amount-error" className="text-sm font-medium text-missed-fg">
                {errors.dosageAmount.message}
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="med-dosage-unit">복용 단위</Label>
            <select
              id="med-dosage-unit"
              className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              {...register('dosageUnit')}
            >
              {Object.entries(DOSAGE_UNIT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label} ({value})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="med-total-qty">총 처방/보유 수량 (선택)</Label>
            <Input
              id="med-total-qty"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              placeholder="예: 30"
              aria-invalid={Boolean(errors.totalQuantity)}
              aria-describedby={errors.totalQuantity ? 'med-total-qty-error' : undefined}
              {...register('totalQuantity')}
            />
            {errors.totalQuantity && (
              <p id="med-total-qty-error" className="text-sm font-medium text-missed-fg">
                {errors.totalQuantity.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="med-remaining-qty">현재 잔여 수량 (선택)</Label>
            <Input
              id="med-remaining-qty"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              placeholder="예: 30"
              aria-invalid={Boolean(errors.remainingQuantity)}
              aria-describedby={errors.remainingQuantity ? 'med-remaining-qty-error' : undefined}
              {...register('remainingQuantity')}
            />
            {errors.remainingQuantity && (
              <p id="med-remaining-qty-error" className="text-sm font-medium text-missed-fg">
                {errors.remainingQuantity.message}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle/50 p-3.5">
          <label
            htmlFor="med-prn"
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-sm font-semibold text-foreground">
                필요시 복용(PRN) 약물
              </span>
              <span className="block text-xs text-muted-foreground">
                진통제·해열제처럼 증상이 있을 때만 복용하는 약물이라면 켜고 안전 간격을 설정하세요.
              </span>
            </div>
            <input
              id="med-prn"
              type="checkbox"
              className="h-5 w-5 shrink-0 cursor-pointer"
              {...register('prn')}
            />
          </label>

          {watchedPrn && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="med-min-interval">최소 복용 간격 (시간, 1~72)</Label>
                <Input
                  id="med-min-interval"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={72}
                  step={1}
                  placeholder="예: 4"
                  aria-invalid={Boolean(errors.minIntervalHours)}
                  aria-describedby={errors.minIntervalHours ? 'med-min-interval-error' : undefined}
                  {...register('minIntervalHours')}
                />
                {errors.minIntervalHours && (
                  <p id="med-min-interval-error" className="text-sm font-medium text-missed-fg">
                    {errors.minIntervalHours.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="med-max-daily">1일 최대 복용 횟수 (1~24)</Label>
                <Input
                  id="med-max-daily"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={24}
                  step={1}
                  placeholder="예: 4"
                  aria-invalid={Boolean(errors.maxDailyDoses)}
                  aria-describedby={errors.maxDailyDoses ? 'med-max-daily-error' : undefined}
                  {...register('maxDailyDoses')}
                />
                {errors.maxDailyDoses && (
                  <p id="med-max-daily-error" className="text-sm font-medium text-missed-fg">
                    {errors.maxDailyDoses.message}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="med-memo">복용 메모 (선택)</Label>
          <Input
            id="med-memo"
            maxLength={500}
            placeholder="예: 열이 38도 이상일 때 식후 복용"
            aria-invalid={Boolean(errors.instructionsMemo)}
            aria-describedby={errors.instructionsMemo ? 'med-memo-error' : undefined}
            {...register('instructionsMemo')}
          />
          {errors.instructionsMemo && (
            <p id="med-memo-error" className="text-sm font-medium text-missed-fg">
              {errors.instructionsMemo.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => handleDialogOpenChange(false)}>
            취소
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '저장 중...' : editingMedication ? '수정 저장' : '약물 등록'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
