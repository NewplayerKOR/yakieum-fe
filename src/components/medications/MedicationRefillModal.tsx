import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, History, PackagePlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { CardListSkeleton } from '@/components/ui/skeleton';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { getErrorMessage } from '@/types/error-codes';

interface MedicationRefillModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number;
  medication: Medication | null;
  canEdit: boolean;
}

function formatDateTime(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

/**
 * 약물 재처방·리필 수량 보충 및 리필 이력 조회 모달.
 */
export function MedicationRefillModal({
  open,
  onOpenChange,
  profileId,
  medication,
  canEdit,
}: MedicationRefillModalProps) {
  const queryClient = useQueryClient();
  const [addedQuantity, setAddedQuantity] = useState('30');
  const [updateTotalQuantity, setUpdateTotalQuantity] = useState(true);
  const [memo, setMemo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const refillsQuery = useQuery({
    queryKey: ['medications', profileId, medication?.medicationId, 'refills'],
    queryFn: () => medicationService.getMedicationRefills(profileId, medication!.medicationId),
    enabled: open && medication !== null,
  });

  const refillMutation = useMutation({
    mutationFn: async () => {
      const offlineMessage = assertOnlineForUnsupportedAction('약물 리필 등록');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      const parsedAmount = Number(addedQuantity);
      return medicationService.refillMedication(profileId, medication!.medicationId, {
        addedQuantity: parsedAmount,
        updateTotalQuantity,
        memo: memo.trim() ? memo.trim() : null,
      });
    },
    onSuccess: async (created) => {
      setFormError(null);
      setMemo('');
      setSuccessMessage(
        `${created.addedQuantity}${medication ? DOSAGE_UNIT_LABELS[medication.dosageUnit] : ''} 보충 완료 (현재 잔여 ${created.newRemaining}${medication ? DOSAGE_UNIT_LABELS[medication.dosageUnit] : ''}${created.daysRemaining != null ? ` · 예상 D-${created.daysRemaining}` : ''}).`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
        queryClient.invalidateQueries({
          queryKey: ['medications', profileId, medication?.medicationId, 'refills'],
        }),
      ]);
    },
    onError: (error) => {
      setSuccessMessage(null);
      setFormError(
        getOfflineWriteErrorMessage(error, '약물 리필 등록', '약물 리필 등록에 실패했습니다.'),
      );
    },
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setFormError(null);
      setSuccessMessage(null);
      setMemo('');
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    const parsedAmount = Number(addedQuantity);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('보충 수량은 0보다 큰 숫자로 입력해 주세요.');
      return;
    }
    refillMutation.mutate();
  };

  const unitLabel = medication ? DOSAGE_UNIT_LABELS[medication.dosageUnit] : '';

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title={medication ? `${medication.displayName} 리필 관리` : '약물 리필 관리'}
      description={
        medication
          ? `현재 잔여 ${medication.remainingQuantity ?? 0}${unitLabel}${medication.daysRemaining != null ? ` · 예상 소진 D-${medication.daysRemaining} (${medication.estimatedDepletionDate ?? ''})` : ''}`
          : undefined
      }
      className="max-w-xl"
    >
      <div className="space-y-5">
        {canEdit ? (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <OfflineNotice actionLabel="약물 리필 등록" />

            {successMessage && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{successMessage}</span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="refill-added-qty">보충 수량 ({unitLabel})</Label>
                <Input
                  id="refill-added-qty"
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  step="0.5"
                  autoFocus
                  data-autofocus="true"
                  value={addedQuantity}
                  onChange={(event) => {
                    setFormError(null);
                    setAddedQuantity(event.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="refill-memo">메모 (선택)</Label>
                <Input
                  id="refill-memo"
                  maxLength={200}
                  placeholder="예: 내과 정기 재처방 30일분"
                  value={memo}
                  onChange={(event) => setMemo(event.target.value)}
                />
              </div>
            </div>

            <label
              htmlFor="refill-update-total"
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-sm"
            >
              <input
                id="refill-update-total"
                type="checkbox"
                checked={updateTotalQuantity}
                onChange={(event) => setUpdateTotalQuantity(event.target.checked)}
                className="h-5 w-5 shrink-0 cursor-pointer"
              />
              <span className="text-foreground">총 처방/보유 수량도 함께 갱신하기</span>
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                닫기
              </Button>
              <Button
                type="submit"
                disabled={refillMutation.isPending}
                aria-busy={refillMutation.isPending}
              >
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
                {refillMutation.isPending ? '등록 중...' : '리필 수량 추가'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
            열람 전용(VIEWER) 권한에서는 리필 이력 조회만 가능합니다.
          </div>
        )}

        <div className="space-y-2.5 border-t border-border-subtle pt-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-icon-brand" aria-hidden="true" />
            <h3 className="text-sm font-bold text-foreground">최근 리필 이력</h3>
          </div>

          {refillsQuery.isLoading ? (
            <CardListSkeleton label="리필 이력을 불러오는 중..." count={2} compact />
          ) : refillsQuery.isError ? (
            <p role="alert" className="text-sm font-medium text-missed-fg">
              {getErrorMessage(refillsQuery.error, '리필 이력을 불러오지 못했습니다.')}
            </p>
          ) : !refillsQuery.data || refillsQuery.data.length === 0 ? (
            <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-4 text-center text-sm text-muted-foreground">
              아직 등록된 리필 이력이 없습니다.
            </p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {refillsQuery.data.map((log) => (
                <li
                  key={log.refillLogId}
                  className="rounded-xl border border-border-subtle bg-subtle/60 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="taken" className="px-2 py-0.5 text-xs">
                        +{log.addedQuantity}
                        {unitLabel}
                      </Badge>
                      <span className="font-semibold tabular-nums text-foreground">
                        {log.previousRemaining ?? 0} → {log.newRemaining}
                        {unitLabel}
                      </span>
                      {log.daysRemaining != null && (
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          D-{log.daysRemaining}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs tabular-nums text-caption">
                      {formatDateTime(log.refilledAt)}
                    </span>
                  </div>
                  {(log.memo || log.recordedByUserName) && (
                    <p className="mt-1 text-xs text-muted-foreground break-words">
                      {log.memo ? `${log.memo}` : ''}
                      {log.memo && log.recordedByUserName ? ' · ' : ''}
                      {log.recordedByUserName ? `기록자: ${log.recordedByUserName}` : ''}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
