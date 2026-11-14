import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  RotateCcw,
  SkipForward,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { cn } from '@/lib/utils';
import * as intakeService from '@/services/intake.service';
import {
  INTAKE_STATUS_META,
  formatIsoTime,
  getLocalDateString,
  type IntakeLogItem,
  type UpdateIntakeStatusRequest,
} from '@/services/intake.service';
import { DOSAGE_UNIT_LABELS } from '@/services/medication.service';
import { MEAL_TIMING_LABELS, TIME_SLOT_LABELS } from '@/services/schedule.service';
import { IntakeStatus } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

interface TodayIntakeSectionProps {
  profileId: number;
  canEdit: boolean;
  highlightLogId?: number | null;
}

const MAX_SNOOZE_COUNT = 3;

function renderStatusIcon(status: IntakeStatus) {
  switch (status) {
    case IntakeStatus.TAKEN:
      return <Check className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.MISSED:
      return <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.SKIPPED:
      return <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />;
    case IntakeStatus.SNOOZED:
      return <BellRing className="h-3.5 w-3.5" aria-hidden="true" />;
    default:
      return <Clock className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function TodayIntakeSection({
  profileId,
  canEdit,
  highlightLogId = null,
}: TodayIntakeSectionProps) {
  const queryClient = useQueryClient();
  const todayDate = getLocalDateString();
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const checklistQuery = useQuery({
    queryKey: ['intake-logs', profileId, selectedDate],
    queryFn: () => intakeService.getIntakeLogs(profileId, selectedDate),
  });

  const statusMutation = useMutation({
    mutationFn: ({ logId, payload }: { logId: number; payload: UpdateIntakeStatusRequest }) =>
      intakeService.updateIntakeStatus(profileId, logId, payload),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['medications', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['statistics', profileId] }),
      ]);

      const remainingText =
        result.medicationRemainingQuantity !== null
          ? ` (잔여 수량: ${result.medicationRemainingQuantity})`
          : '';
      const lowStockText = result.lowStockWarning ? ' · 잔여 수량이 부족합니다.' : '';

      if (result.currentStatus === IntakeStatus.TAKEN) {
        setFeedback({
          type: 'success',
          text: `복용을 기록했습니다.${remainingText}${lowStockText}`,
        });
      } else if (result.currentStatus === IntakeStatus.SKIPPED) {
        setFeedback({
          type: 'success',
          text: '이번 복약을 건너뛰기로 기록했습니다.',
        });
      } else {
        setFeedback({
          type: 'success',
          text: `복용 대기 상태로 되돌렸습니다.${remainingText}`,
        });
      }
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '복약 상태 변경에 실패했습니다.'),
      });
    },
  });

  const snoozeMutation = useMutation({
    mutationFn: ({ logId, snoozeMinutes }: { logId: number; snoozeMinutes: 10 | 30 }) =>
      intakeService.snoozeIntake(profileId, logId, { snoozeMinutes }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] });
      setFeedback({
        type: 'success',
        text: `${result.snoozeCount}/${result.maxSnoozeCount}회 다시 알림이 설정되었습니다. (${formatIsoTime(result.nextSnoozeAt)})`,
      });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: getErrorMessage(error, '다시 알림 설정에 실패했습니다.'),
      });
    },
  });

  const sortedLogs = useMemo(() => {
    const logs = checklistQuery.data?.logs ?? [];
    return [...logs].sort((a, b) => a.scheduledDateTime.localeCompare(b.scheduledDateTime));
  }, [checklistQuery.data?.logs]);

  const summary = checklistQuery.data?.summary;
  const isBusy = statusMutation.isPending || snoozeMutation.isPending;

  const handleStatusChange = (log: IntakeLogItem, status: 'TAKEN' | 'SKIPPED' | 'PENDING') => {
    setFeedback(null);
    statusMutation.mutate({
      logId: log.logId,
      payload: { status },
    });
  };

  const handleSnooze = (log: IntakeLogItem, snoozeMinutes: 10 | 30) => {
    setFeedback(null);
    snoozeMutation.mutate({
      logId: log.logId,
      snoozeMinutes,
    });
  };

  return (
    <section className="space-y-4" aria-label="오늘의 복약 체크리스트">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <CardTitle>오늘의 복약 체크리스트</CardTitle>
              <CardDescription>
                예정 시각 순으로 복약 여부를 원터치로 기록합니다.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                ariaLabel="조회 날짜"
                value={selectedDate}
                onChange={(nextDate) => {
                  setFeedback(null);
                  setSelectedDate(nextDate || todayDate);
                }}
                presets={[{ label: '오늘', value: todayDate }]}
                className="w-auto min-h-11 min-w-[168px]"
              />
              {selectedDate !== todayDate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFeedback(null);
                    setSelectedDate(todayDate);
                  }}
                >
                  오늘
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        {summary && (
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-xl bg-subtle px-3 py-2.5">
                <span className="block text-xs text-caption">전체</span>
                <span className="text-lg font-bold text-foreground">{summary.totalCount}건</span>
              </div>
              <div className="rounded-xl bg-taken-bg px-3 py-2.5">
                <span className="block text-xs text-taken-fg">복용 완료</span>
                <span className="text-lg font-bold text-taken-fg">{summary.takenCount}건</span>
              </div>
              <div className="rounded-xl bg-pending-bg px-3 py-2.5">
                <span className="block text-xs text-pending-fg">복용 대기</span>
                <span className="text-lg font-bold text-pending-fg">{summary.pendingCount}건</span>
              </div>
              <div className="rounded-xl bg-snoozed-bg px-3 py-2.5">
                <span className="block text-xs text-snoozed-fg">다시 알림</span>
                <span className="text-lg font-bold text-snoozed-fg">{summary.snoozedCount}건</span>
              </div>
              <div className="rounded-xl bg-missed-bg px-3 py-2.5">
                <span className="block text-xs text-missed-fg">미복용/건너뜀</span>
                <span className="text-lg font-bold text-missed-fg">
                  {summary.missedCount + summary.skippedCount}건
                </span>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'error'
              ? 'flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
              : 'flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
          }
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
        </div>
      )}

      {!canEdit && (
        <div className="rounded-xl border border-border-subtle bg-subtle px-4 py-3 text-sm text-muted-foreground">
          현재 프로필은 읽기 전용(VIEWER) 권한입니다. 복약 체크 및 다시 알림 변경은 편집 권한이
          있는 보호자만 가능합니다.
        </div>
      )}

      {checklistQuery.isLoading ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            오늘의 복약 일정을 불러오는 중입니다...
          </CardContent>
        </Card>
      ) : checklistQuery.isError ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-missed-fg">
            {getErrorMessage(checklistQuery.error, '오늘의 복약 일정을 불러오지 못했습니다.')}
          </CardContent>
        </Card>
      ) : sortedLogs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p className="text-base font-semibold text-foreground">
              예정된 복약 일정이 없습니다.
            </p>
            <p className="text-sm text-muted-foreground">
              복용 약물 화면에서 약물과 하이브리드 스케줄을 등록하면 오늘의 체크리스트가
              자동 생성됩니다.
            </p>
            <Link to="/medications">
              <Button variant="outline" size="sm">
                약물·스케줄 관리로 이동
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sortedLogs.map((log) => {
            const statusMeta = INTAKE_STATUS_META[log.status];
            const isActionablePending =
              log.status === IntakeStatus.PENDING ||
              log.status === IntakeStatus.SNOOZED ||
              log.status === IntakeStatus.MISSED;
            const isCompletedOrSkipped =
              log.status === IntakeStatus.TAKEN || log.status === IntakeStatus.SKIPPED;
            const snoozeLimitReached = log.snoozeCount >= MAX_SNOOZE_COUNT;
            const isHighlighted = highlightLogId !== null && log.logId === highlightLogId;

            return (
              <Card
                key={log.logId}
                data-highlighted={isHighlighted ? 'true' : undefined}
                className={cn(isHighlighted && 'border-primary ring-2 ring-primary')}
              >
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-lg font-bold tabular-nums text-foreground">
                        {formatIsoTime(log.scheduledDateTime)}
                      </span>
                      {log.timeSlot && (
                        <span className="rounded-lg bg-subtle px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                          {TIME_SLOT_LABELS[log.timeSlot]}
                        </span>
                      )}
                      {log.mealTiming && (
                        <span className="rounded-lg bg-subtle px-2.5 py-0.5 text-xs font-medium text-caption">
                          {MEAL_TIMING_LABELS[log.mealTiming]}
                        </span>
                      )}
                      <Badge variant={statusMeta.badgeVariant}>
                        {renderStatusIcon(log.status)}
                        {statusMeta.label}
                      </Badge>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-foreground">
                        {log.medicationDisplayName}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        1회 복용량: {log.dosageAmount} {DOSAGE_UNIT_LABELS[log.dosageUnit]}
                      </p>
                    </div>

                    {log.status === IntakeStatus.SNOOZED && log.nextSnoozeAt && (
                      <p className="text-xs font-medium text-snoozed-fg">
                        다시 알림 ({log.snoozeCount}/{MAX_SNOOZE_COUNT}) · 다음 알림{' '}
                        {formatIsoTime(log.nextSnoozeAt)}
                      </p>
                    )}

                    {log.checkedByUserName && (
                      <p className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground">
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

                  {canEdit && (
                    <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                      {isActionablePending && (
                        <>
                          <Button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(log, 'TAKEN')}
                            className="min-h-12 w-full sm:w-auto sm:min-w-36"
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            먹었어요
                          </Button>
                          <div className="flex flex-wrap gap-2">
                            {log.status !== IntakeStatus.MISSED && (
                              <>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy || snoozeLimitReached}
                                  onClick={() => handleSnooze(log, 10)}
                                >
                                  10분 후
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy || snoozeLimitReached}
                                  onClick={() => handleSnooze(log, 30)}
                                >
                                  30분 후
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(log, 'SKIPPED')}
                            >
                              건너뛰기
                            </Button>
                          </div>
                          {log.status !== IntakeStatus.MISSED && snoozeLimitReached && (
                            <span className="text-xs font-medium text-snoozed-fg">
                              다시 알림 {MAX_SNOOZE_COUNT}회 한도에 도달했습니다.
                            </span>
                          )}
                        </>
                      )}

                      {isCompletedOrSkipped && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(log, 'PENDING')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          복용 취소
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
