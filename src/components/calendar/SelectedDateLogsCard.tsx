import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Pill,
  RotateCcw,
  SkipForward,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { OfflineSyncBanner } from '@/components/intake/OfflineSyncBanner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useOptionalAuth } from '@/lib/auth';
import {
  OFFLINE_QUEUED_BADGE_TEXT,
  applyOptimisticIntakeQueue,
  executeOrQueueIntakeStatus,
  formatManualSyncFeedback,
  formatQueuedStatusFeedback,
  resolveQueueUserScope,
  useOfflineIntakeQueue,
} from '@/lib/offline-intake-queue';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import * as intakeService from '@/services/intake.service';
import { INTAKE_STATUS_META, formatIsoTime, type UpdateIntakeStatusRequest } from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import { DOSAGE_UNIT_LABELS, type Medication } from '@/services/medication.service';
import { MEAL_TIMING_LABELS, TIME_SLOT_LABELS } from '@/services/schedule.service';
import { formatKoreanDateLabel } from '@/services/statistics.service';
import { IntakeStatus } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

interface SelectedDateLogsCardProps {
  profileId: number;
  selectedDate: string;
  canEdit: boolean;
}

export function SelectedDateLogsCard({
  profileId,
  selectedDate,
  canEdit,
}: SelectedDateLogsCardProps) {
  const auth = useOptionalAuth();
  const userId = auth?.user?.userId ?? null;
  const queueUserScope = resolveQueueUserScope(auth);
  const queryClient = useQueryClient();
  const {
    queuedItems: queuedOfflineItems,
    isSyncing: isQueueSyncing,
    syncNow: syncOfflineQueueNow,
  } = useOfflineIntakeQueue({
    userId: queueUserScope,
    profileId,
    queryClient,
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const checklistQuery = useQuery({
    queryKey: ['intake-logs', profileId, selectedDate],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'intake-logs', variant: selectedDate },
        fetcher: () => intakeService.getIntakeLogs(profileId, selectedDate),
      }),
  });

  const medicationsQuery = useQuery({
    queryKey: ['medications', profileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'medications', variant: 'active' },
        fetcher: () => medicationService.getMedications(profileId, true),
      }),
  });

  const medicationsById = useMemo(() => {
    const map = new Map<number, Medication>();
    for (const med of medicationsQuery.data ?? []) {
      map.set(med.medicationId, med);
    }
    return map;
  }, [medicationsQuery.data]);

  const statusMutation = useMutation({
    mutationFn: ({ logId, payload }: { logId: number; payload: UpdateIntakeStatusRequest }) =>
      executeOrQueueIntakeStatus({
        userId: queueUserScope,
        profileId,
        logId,
        payload,
      }),
    onSuccess: async (outcome) => {
      if (outcome.kind === 'queued') {
        setFeedback(formatQueuedStatusFeedback(outcome.queuedItem.status));
        return;
      }

      const result = outcome.result;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['statistics', profileId] }),
      ]);
      if (result.currentStatus === IntakeStatus.TAKEN) {
        setFeedback({ type: 'success', text: '선택한 날짜의 복용 완료를 기록했습니다.' });
      } else if (result.currentStatus === IntakeStatus.SKIPPED) {
        setFeedback({ type: 'success', text: '건너뛰기로 기록했습니다.' });
      } else {
        setFeedback({ type: 'success', text: '복용 대기 상태로 되돌렸습니다.' });
      }
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '복약 기록 상태를 변경하지 못했습니다.'),
      });
    },
  });

  const optimistic = useMemo(
    () => applyOptimisticIntakeQueue(checklistQuery.data, queuedOfflineItems),
    [checklistQuery.data, queuedOfflineItems],
  );

  const sortedLogs = useMemo(
    () => [...optimistic.logs].sort((a, b) => a.scheduledDateTime.localeCompare(b.scheduledDateTime)),
    [optimistic.logs],
  );

  const summary = optimistic.summary;

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle>{formatKoreanDateLabel(selectedDate)} 복약 내역</CardTitle>
        <CardDescription>
          {summary
            ? `총 ${summary.totalCount}건 중 ${summary.takenCount}건 복용 완료 · 미복용 ${summary.missedCount}건 · 건너뜀 ${summary.skippedCount}건`
            : '선택한 날짜의 복약 내역을 조회합니다.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <OfflineSyncBanner
          pendingCount={queuedOfflineItems.length}
          isSyncing={isQueueSyncing}
          onSyncNow={() => {
            void syncOfflineQueueNow().then((res) => {
              setFeedback(formatManualSyncFeedback(res));
            });
          }}
        />

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={
              feedback.type === 'error'
                ? 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                : 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
            }
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
          </div>
        )}

        {checklistQuery.isLoading ? (
          <p className="py-4 text-sm text-muted-foreground">복약 내역을 불러오는 중입니다...</p>
        ) : checklistQuery.isError ? (
          <p role="alert" className="py-4 text-sm font-medium text-missed-fg">
            {getErrorMessage(checklistQuery.error, '해당 날짜의 복약 내역을 불러오지 못했습니다.')}
          </p>
        ) : sortedLogs.length === 0 ? (
          <p className="rounded-xl border border-border-subtle bg-subtle px-4 py-6 text-center text-sm text-muted-foreground">
            선택한 날짜에 예정된 복약 일정이 없습니다.
          </p>
        ) : (
          <ul className="space-y-3">
            {sortedLogs.map((log) => {
              const statusMeta = INTAKE_STATUS_META[log.status];
              const medication = medicationsById.get(log.medicationId);
              const displayGroupName = log.medicationGroupName ?? medication?.groupName ?? null;
              const etcOtcName = medication?.drugInfo?.etcOtcName ?? null;
              const itemImageUrl = medication?.drugInfo?.itemImageUrl ?? null;
              const instructionsMemo = medication?.instructionsMemo ?? null;

              const canMark =
                log.status === IntakeStatus.PENDING ||
                log.status === IntakeStatus.SNOOZED ||
                log.status === IntakeStatus.MISSED;
              const canRollback =
                log.status === IntakeStatus.TAKEN || log.status === IntakeStatus.SKIPPED;

              return (
                <li
                  key={log.logId}
                  className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {itemImageUrl ? (
                      <img
                        src={itemImageUrl}
                        alt={medication?.drugInfo?.itemName ?? log.medicationDisplayName}
                        className="h-12 w-16 shrink-0 rounded-xl border border-border-subtle object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sage text-primary">
                        <Pill className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums text-foreground">
                          <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          {formatIsoTime(log.scheduledDateTime)}
                        </span>
                        {displayGroupName && (
                          <Badge variant="default">{displayGroupName}</Badge>
                        )}
                        {log.timeSlot && (
                          <span className="rounded-md bg-surface px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                            {TIME_SLOT_LABELS[log.timeSlot]}
                          </span>
                        )}
                        {log.mealTiming && (
                          <span className="rounded-md bg-surface px-2 py-0.5 text-xs font-medium text-caption">
                            {MEAL_TIMING_LABELS[log.mealTiming]}
                          </span>
                        )}
                        {etcOtcName && <Badge variant="outline">{etcOtcName}</Badge>}
                        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                        {optimistic.queuedLogIds.has(log.logId) && (
                          <Badge variant="warning">{OFFLINE_QUEUED_BADGE_TEXT}</Badge>
                        )}
                      </div>

                      <p className="text-base font-bold text-foreground break-words">
                        {log.medicationDisplayName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        1회 복용량: {log.dosageAmount} {DOSAGE_UNIT_LABELS[log.dosageUnit]}
                      </p>
                      {instructionsMemo && (
                        <p className="text-xs text-muted-foreground break-words">
                          복용 목적: {instructionsMemo}
                        </p>
                      )}

                      {log.checkedByUserName && (
                        <p className="inline-flex min-w-0 flex-wrap items-center gap-1 text-xs font-medium text-muted-foreground">
                          <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 break-words">
                            체크: {log.checkedByUserName}
                            {log.actualTakenAt ? ` (${formatIsoTime(log.actualTakenAt)})` : ''}
                          </span>
                        </p>
                      )}

                      {log.note && (
                        <p className="text-xs text-caption break-words">메모: {log.note}</p>
                      )}
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {canMark && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={statusMutation.isPending}
                            onClick={() => {
                              setFeedback(null);
                              statusMutation.mutate({
                                logId: log.logId,
                                payload: { status: 'TAKEN' },
                              });
                            }}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            먹었어요
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={statusMutation.isPending}
                            onClick={() => {
                              setFeedback(null);
                              statusMutation.mutate({
                                logId: log.logId,
                                payload: { status: 'SKIPPED' },
                              });
                            }}
                          >
                            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                            건너뛰기
                          </Button>
                        </>
                      )}

                      {canRollback && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={statusMutation.isPending}
                          onClick={() => {
                            setFeedback(null);
                            statusMutation.mutate({
                              logId: log.logId,
                              payload: { status: 'PENDING' },
                            });
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          복용 취소
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
