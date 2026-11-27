import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, CheckCircle2, Pill, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CardListSkeleton } from '@/components/ui/skeleton';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { applyOptimisticMedicationStock } from '@/lib/optimistic-cache';
import * as intakeService from '@/services/intake.service';
import { formatIsoTime, type PrnIntakeLogItem } from '@/services/intake.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { ApiError, ErrorCode, getErrorMessage } from '@/types/error-codes';

interface PrnIntakeSectionProps {
  profileId: number;
  selectedDate: string;
  canEdit: boolean;
  medications: Medication[];
}

interface PendingForcePayload {
  medicationId: number;
  dosageAmount: number;
  note: string | null;
  reasonMessage: string;
}

/**
 * 필요시 복용(PRN) 빠른 복용 기록, 409 안전 가드 확인 모달 및 당일 PRN 이력/삭제 섹션.
 */
export function PrnIntakeSection({
  profileId,
  selectedDate,
  canEdit,
  medications,
}: PrnIntakeSectionProps) {
  const queryClient = useQueryClient();
  const prnMedications = medications.filter((med) => med.prn === true);

  const [selectedMedicationId, setSelectedMedicationId] = useState<string>('');
  const [dosageAmountInput, setDosageAmountInput] = useState<string | null>(null);
  const [note, setNote] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [safetyGuardPending, setSafetyGuardPending] = useState<PendingForcePayload | null>(null);

  const selectedMed =
    prnMedications.find((med) => String(med.medicationId) === selectedMedicationId) ??
    prnMedications[0] ??
    null;
  const effectiveMedicationId = selectedMed ? String(selectedMed.medicationId) : '';
  const dosageAmount = dosageAmountInput ?? (selectedMed ? String(selectedMed.dosageAmount) : '1');

  const prnLogsQuery = useQuery({
    queryKey: ['intake-logs', profileId, 'prn', selectedDate],
    queryFn: () =>
      intakeService.getPrnIntakeLogs(profileId, {
        startDate: selectedDate,
        endDate: selectedDate,
      }),
    enabled: profileId > 0,
  });

  const invalidatePrnDependents = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId, 'prn'] }),
      queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'today'] }),
    ]);
  };

  const createPrnMutation = useMutation({
    mutationFn: async (params: {
      medicationId: number;
      dosageAmount: number;
      note: string | null;
      force: boolean;
    }) => {
      const offlineMessage = assertOnlineForUnsupportedAction('필요시 복용(PRN) 기록');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return intakeService.createPrnIntakeLog(profileId, {
        medicationId: params.medicationId,
        dosageAmount: params.dosageAmount,
        note: params.note,
        force: params.force,
      });
    },
    onSuccess: async (saved) => {
      setSafetyGuardPending(null);
      setNote('');
      await invalidatePrnDependents();
      setFeedback({
        type: 'success',
        text: `${saved.medicationName} ${saved.dosageAmount}${DOSAGE_UNIT_LABELS[saved.dosageUnit]} 필요시 복용을 기록했습니다.${saved.safetyOverride ? ' (안전 가드 확인 후 기록됨)' : ''}`,
      });
    },
    onError: (error, variables) => {
      if (
        !variables.force &&
        error instanceof ApiError &&
        (error.status === 409 || error.code === ErrorCode.PRN_SAFETY_GUARD_TRIGGERED)
      ) {
        setSafetyGuardPending({
          medicationId: variables.medicationId,
          dosageAmount: variables.dosageAmount,
          note: variables.note,
          reasonMessage:
            error.message ||
            '최소 복용 간격이 지나지 않았거나 1일 최대 복용 횟수를 초과했습니다.',
        });
        return;
      }
      setSafetyGuardPending(null);
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '필요시 복용(PRN) 기록',
          '필요시 복용 기록 저장에 실패했습니다.',
        ),
      });
    },
  });

  const deletePrnMutation = useMutation({
    mutationFn: async (prnLog: PrnIntakeLogItem) => {
      const offlineMessage = assertOnlineForUnsupportedAction('필요시 복용(PRN) 기록 삭제');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      await intakeService.deletePrnIntakeLog(profileId, prnLog.prnLogId);
      return prnLog;
    },
    onMutate: async (prnLog) => {
      const prnQueryKey = ['intake-logs', profileId, 'prn', selectedDate] as const;
      const medsQueryKey = ['medications', profileId] as const;
      await Promise.all([
        queryClient.cancelQueries({ queryKey: prnQueryKey }),
        queryClient.cancelQueries({ queryKey: medsQueryKey }),
      ]);

      const previousLogs = queryClient.getQueryData<PrnIntakeLogItem[]>(prnQueryKey);
      const previousMedications = queryClient.getQueryData<Medication[]>(medsQueryKey);

      if (previousLogs) {
        queryClient.setQueryData<PrnIntakeLogItem[]>(
          prnQueryKey,
          previousLogs.filter((item) => item.prnLogId !== prnLog.prnLogId),
        );
      }
      if (previousMedications) {
        const stockRestore = new Map<number, number>([[prnLog.medicationId, prnLog.dosageAmount]]);
        queryClient.setQueryData(
          medsQueryKey,
          applyOptimisticMedicationStock(previousMedications, stockRestore),
        );
      }

      return { prnQueryKey, medsQueryKey, previousLogs, previousMedications };
    },
    onSuccess: (deleted) => {
      setFeedback({
        type: 'success',
        text: `'${deleted.medicationName}' 필요시 복용 기록을 삭제하고 잔여 수량을 복원했습니다.`,
      });
    },
    onError: (error, _prnLog, context) => {
      if (context) {
        if (context.previousLogs !== undefined) {
          queryClient.setQueryData(context.prnQueryKey, context.previousLogs);
        }
        if (context.previousMedications !== undefined) {
          queryClient.setQueryData(context.medsQueryKey, context.previousMedications);
        }
      }
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '필요시 복용(PRN) 기록 삭제',
          '필요시 복용 기록 삭제에 실패했습니다.',
        ),
      });
    },
    onSettled: async () => {
      await invalidatePrnDependents();
    },
  });

  const logs = prnLogsQuery.data ?? [];
  if (prnMedications.length === 0 && logs.length === 0) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const medId = Number(effectiveMedicationId);
    const parsedDosage = Number(dosageAmount);
    if (!Number.isInteger(medId) || medId <= 0) {
      setFeedback({ type: 'error', text: '복용할 필요시(PRN) 약물을 선택해 주세요.' });
      return;
    }
    if (!Number.isFinite(parsedDosage) || parsedDosage <= 0) {
      setFeedback({ type: 'error', text: '복용량은 0보다 큰 숫자로 입력해 주세요.' });
      return;
    }
    createPrnMutation.mutate({
      medicationId: medId,
      dosageAmount: parsedDosage,
      note: note.trim() ? note.trim() : null,
      force: false,
    });
  };

  return (
    <section aria-label="필요시 복용(PRN) 기록">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2">
            <Pill className="h-5 w-5 shrink-0 text-icon-brand" aria-hidden="true" />
            <CardTitle>필요시 복용 (PRN)</CardTitle>
          </div>
          <CardDescription>
            증상이 있을 때 복용한 상비약·진통제를 기록합니다. 최소 복용 간격이나 1일 최대 횟수를
            초과하면 안전 가드 경고가 표시됩니다.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={
                feedback.type === 'success'
                  ? 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                  : 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
              }
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
            </div>
          )}

          {canEdit && prnMedications.length > 0 && (
            <form
              aria-label="필요시 복용 빠른 기록"
              onSubmit={handleSubmit}
              noValidate
              className="space-y-3 rounded-xl border border-border-subtle bg-subtle/60 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="min-w-0 space-y-1.5 sm:col-span-2">
                  <Label htmlFor="prn-medication-select">PRN 약물 선택</Label>
                  <select
                    id="prn-medication-select"
                    value={effectiveMedicationId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      setSelectedMedicationId(nextId);
                      const found = prnMedications.find((m) => String(m.medicationId) === nextId);
                      if (found) {
                        setDosageAmountInput(String(found.dosageAmount));
                      }
                    }}
                    className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {prnMedications.map((med) => (
                      <option key={med.medicationId} value={med.medicationId}>
                        {med.displayName}
                        {med.minIntervalHours ? ` · 최소 ${med.minIntervalHours}시간` : ''}
                        {med.maxDailyDoses ? ` · 1일 최대 ${med.maxDailyDoses}회` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="prn-dosage-amount">
                    복용량 ({selectedMed ? DOSAGE_UNIT_LABELS[selectedMed.dosageUnit] : '단위'})
                  </Label>
                  <Input
                    id="prn-dosage-amount"
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    step="0.5"
                    value={dosageAmount}
                    onChange={(event) => setDosageAmountInput(event.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="prn-note">복용 사유 / 메모 (선택)</Label>
                  <Input
                    id="prn-note"
                    maxLength={200}
                    placeholder="예: 두통 증상으로 복용"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={createPrnMutation.isPending}
                  aria-busy={createPrnMutation.isPending}
                  className="shrink-0"
                >
                  {createPrnMutation.isPending ? '기록 중...' : '필요시 복용 기록'}
                </Button>
              </div>
            </form>
          )}

          {prnLogsQuery.isLoading ? (
            <CardListSkeleton label="필요시 복용 이력을 불러오는 중..." count={2} compact />
          ) : prnLogsQuery.isError ? (
            <p role="alert" className="text-sm font-medium text-missed-fg">
              {getErrorMessage(prnLogsQuery.error, '필요시 복용 이력을 불러오지 못했습니다.')}
            </p>
          ) : logs.length === 0 ? (
            <p className="rounded-xl border border-border-subtle bg-subtle/40 px-4 py-4 text-center text-sm text-muted-foreground">
              {selectedDate}에 기록된 필요시 복용 내역이 없습니다.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {logs.map((log) => (
                <li
                  key={log.prnLogId}
                  className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="min-w-0 max-w-full font-bold text-foreground break-words">
                        {log.medicationName}
                      </span>
                      <Badge variant="outline" className="px-2 py-0.5 text-xs">
                        {log.dosageAmount}
                        {DOSAGE_UNIT_LABELS[log.dosageUnit]}
                      </Badge>
                      {log.medicationGroupName && (
                        <Badge variant="default" className="px-2 py-0.5 text-xs">
                          {log.medicationGroupName}
                        </Badge>
                      )}
                      {log.safetyOverride && (
                        <Badge variant="warning" className="px-2 py-0.5 text-xs">
                          안전 가드 확인 후 복용
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      복용 시각 {formatIsoTime(log.takenAt)}
                      {log.checkedByUserName ? ` · 기록: ${log.checkedByUserName}` : ''}
                      {log.remainingQuantity != null
                        ? ` · 잔여 ${log.remainingQuantity}${DOSAGE_UNIT_LABELS[log.dosageUnit]}`
                        : ''}
                    </p>
                    {log.note && (
                      <p className="text-xs text-foreground break-words">{log.note}</p>
                    )}
                  </div>

                  {canEdit && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={deletePrnMutation.isPending}
                      onClick={() => deletePrnMutation.mutate(log)}
                      className="shrink-0 self-start sm:self-center"
                    >
                      <Trash2 className="h-4 w-4 text-missed-fg" aria-hidden="true" />
                      삭제
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={safetyGuardPending !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !createPrnMutation.isPending) {
            setSafetyGuardPending(null);
          }
        }}
        title="필요시 복용(PRN) 안전 가드 경고"
        description="과다 복용을 예방하기 위해 안전 기준 초과 여부를 다시 한 번 확인해 주세요."
      >
        {safetyGuardPending && (
          <div className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3.5 text-sm font-medium text-danger-fg"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-bold">{safetyGuardPending.reasonMessage}</p>
                <p className="text-xs leading-relaxed">
                  의사 또는 약사의 별도 지시가 있는 경우에만 복용 기록을 강제 저장하세요.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                autoFocus
                data-autofocus="true"
                disabled={createPrnMutation.isPending}
                onClick={() => setSafetyGuardPending(null)}
              >
                취소
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={createPrnMutation.isPending}
                aria-busy={createPrnMutation.isPending}
                onClick={() => {
                  createPrnMutation.mutate({
                    medicationId: safetyGuardPending.medicationId,
                    dosageAmount: safetyGuardPending.dosageAmount,
                    note: safetyGuardPending.note,
                    force: true,
                  });
                }}
              >
                {createPrnMutation.isPending ? '기록 중...' : '그래도 복용 기록'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
