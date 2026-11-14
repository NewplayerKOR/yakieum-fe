import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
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
import type { DrugDetail } from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { DosageUnit, WarningSeverity } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const optionalNonNegativeNumber = z.preprocess((value) => {
  if (value === '' || value === null || value === undefined) {
    return undefined;
  }
  return Number(value);
}, z.number().min(0, '0 이상이어야 합니다.').optional());

const medicationSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, '복용 약물 표시명을 입력해 주세요.')
    .max(100, '표시명은 100자 이하로 입력해 주세요.'),
  dosageAmount: z.coerce.number().positive('1회 복용량은 0보다 커야 합니다.'),
  dosageUnit: z.enum([
    DosageUnit.TABLET,
    DosageUnit.CAPSULE,
    DosageUnit.PACKET,
    DosageUnit.ML,
    DosageUnit.DROP,
    DosageUnit.PUFF,
    DosageUnit.PATCH,
    DosageUnit.OTHER,
  ]),
  totalQuantity: optionalNonNegativeNumber,
  remainingQuantity: optionalNonNegativeNumber,
  instructionsMemo: z.string().max(500, '메모는 500자 이하로 입력해 주세요.').optional(),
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
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MedicationFormInput, unknown, MedicationFormValues>({
    resolver: zodResolver(medicationSchema),
    mode: 'onTouched',
    defaultValues: {
      displayName: '',
      dosageAmount: 1,
      dosageUnit: DosageUnit.TABLET,
      totalQuantity: '',
      remainingQuantity: '',
      instructionsMemo: '',
    },
  });

  useEffect(() => {
    if (editingMedication) {
      reset({
        displayName: editingMedication.displayName,
        dosageAmount: editingMedication.dosageAmount,
        dosageUnit: editingMedication.dosageUnit,
        totalQuantity: editingMedication.totalQuantity ?? '',
        remainingQuantity: editingMedication.remainingQuantity ?? '',
        instructionsMemo: editingMedication.instructionsMemo ?? '',
      });
    } else if (selectedDrug) {
      reset({
        displayName: selectedDrug.itemName,
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: '',
        remainingQuantity: '',
        instructionsMemo: '',
      });
    } else {
      reset({
        displayName: '',
        dosageAmount: 1,
        dosageUnit: DosageUnit.TABLET,
        totalQuantity: '',
        remainingQuantity: '',
        instructionsMemo: '',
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
    try {
      if (editingMedication) {
        const updated = await medicationService.updateMedication(
          profileId,
          editingMedication.medicationId,
          {
            displayName: values.displayName,
            dosageAmount: values.dosageAmount,
            dosageUnit: values.dosageUnit,
            totalQuantity: values.totalQuantity ?? null,
            remainingQuantity: values.remainingQuantity ?? null,
            instructionsMemo: values.instructionsMemo?.trim()
              ? values.instructionsMemo.trim()
              : null,
          },
        );
        onSaved(updated, false);
      } else {
        const created = await medicationService.createMedication(profileId, {
          itemSeq: selectedDrug?.itemSeq ?? null,
          displayName: values.displayName,
          dosageAmount: values.dosageAmount,
          dosageUnit: values.dosageUnit,
          totalQuantity: values.totalQuantity ?? null,
          remainingQuantity: values.remainingQuantity ?? null,
          instructionsMemo: values.instructionsMemo?.trim()
            ? values.instructionsMemo.trim()
            : null,
        });
        onSaved(created, true);
      }
      handleDialogOpenChange(false);
    } catch (error) {
      setServerError(getErrorMessage(error, '약물 저장에 실패했습니다.'));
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
            placeholder="예: 해열진통제 (타이레놀 500mg)"
            aria-invalid={Boolean(errors.displayName)}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p className="text-sm font-medium text-missed-fg">{errors.displayName.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="med-dosage-amount">1회 복용량</Label>
            <Input
              id="med-dosage-amount"
              type="number"
              step="0.5"
              min="0.1"
              aria-invalid={Boolean(errors.dosageAmount)}
              {...register('dosageAmount')}
            />
            {errors.dosageAmount && (
              <p className="text-sm font-medium text-missed-fg">{errors.dosageAmount.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="med-dosage-unit">복용 단위</Label>
            <select
              id="med-dosage-unit"
              className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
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
              step="0.5"
              min="0"
              placeholder="예: 30"
              {...register('totalQuantity')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="med-remaining-qty">현재 잔여 수량 (선택)</Label>
            <Input
              id="med-remaining-qty"
              type="number"
              step="0.5"
              min="0"
              placeholder="예: 30"
              {...register('remainingQuantity')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="med-memo">복용 메모 (선택)</Label>
          <Input
            id="med-memo"
            placeholder="예: 열이 38도 이상일 때 식후 복용"
            {...register('instructionsMemo')}
          />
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
