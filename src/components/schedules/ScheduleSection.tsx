import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Clock, Edit3, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ScheduleFormModal } from '@/components/schedules/ScheduleFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { OfflineNotice } from '@/components/ui/offline-notice';
import { useOptionalAuth } from '@/lib/auth';
import { fetchWithSnapshotFallback } from '@/lib/offline-snapshots';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import type { Medication } from '@/services/medication.service';
import { formatTimeForInput } from '@/services/profile.service';
import * as scheduleService from '@/services/schedule.service';
import {
  DAY_OF_WEEK_LABELS,
  MEAL_TIMING_LABELS,
  SCHEDULE_TYPE_LABELS,
  TIME_SLOT_LABELS,
  type IntakeSchedule,
} from '@/services/schedule.service';
import { ScheduleType } from '@/types/enums';

interface ScheduleSectionProps {
  profileId: number;
  medications: Medication[];
  canEdit: boolean;
  pendingScheduleMedicationId?: number | null;
  onPendingScheduleHandled?: () => void;
  onFeedback: (feedback: { type: 'success' | 'error'; text: string }) => void;
}

export function ScheduleSection({
  profileId,
  medications,
  canEdit,
  pendingScheduleMedicationId = null,
  onPendingScheduleHandled,
  onFeedback,
}: ScheduleSectionProps) {
  const userId = useOptionalAuth()?.user?.userId ?? null;
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<IntakeSchedule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IntakeSchedule | null>(null);

  const isPendingScheduleTrigger = canEdit && pendingScheduleMedicationId != null;
  const isModalOpen = modalOpen || isPendingScheduleTrigger;
  const effectiveEditingSchedule = isPendingScheduleTrigger ? null : editingSchedule;

  const handleModalOpenChange = (nextOpen: boolean) => {
    setModalOpen(nextOpen);
    if (!nextOpen) {
      onPendingScheduleHandled?.();
    }
  };

  const schedulesQuery = useQuery({
    queryKey: ['schedules', profileId],
    queryFn: () =>
      fetchWithSnapshotFallback({
        scope: { userId, profileId, resource: 'schedules' },
        fetcher: () => scheduleService.getSchedules(profileId, { activeOnly: true }),
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (scheduleId: number) => {
      const offlineMessage = assertOnlineForUnsupportedAction('복약 스케줄 비활성화');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return scheduleService.deleteSchedule(profileId, scheduleId);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
      ]);
      setDeleteTarget(null);
      onFeedback({ type: 'success', text: '복약 스케줄을 비활성화했습니다.' });
    },
    onError: (error) => {
      setDeleteTarget(null);
      onFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '복약 스케줄 비활성화',
          '스케줄 비활성화에 실패했습니다.',
        ),
      });
    },
  });

  const schedules = schedulesQuery.data ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-foreground">복약 스케줄</h2>
          <p className="text-sm text-muted-foreground break-words">
            등록된 스케줄 변경 시 오늘의 복약 체크리스트가 즉시 동기화됩니다.
          </p>
        </div>
        {canEdit && medications.length > 0 && (
          <Button
            variant="secondary"
            onClick={() => {
              onPendingScheduleHandled?.();
              setEditingSchedule(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            스케줄 추가
          </Button>
        )}
      </div>

      <OfflineNotice actionLabel="복약 스케줄 등록·수정·삭제" />

      {schedulesQuery.isLoading ? (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-muted-foreground">스케줄 목록을 불러오는 중...</p>
          </CardContent>
        </Card>
      ) : schedules.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>등록된 복약 스케줄이 없습니다</CardTitle>
            <CardDescription>
              {medications.length === 0
                ? '먼저 복용 약물을 등록한 뒤 복약 스케줄을 추가해 주세요.'
                : '생활 슬롯, 절대 시각 또는 시간 간격으로 복약 스케줄을 등록해 보세요.'}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {schedules.map((schedule) => (
            <Card key={schedule.scheduleId}>
              <CardHeader className="pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="min-w-0 break-words">
                        {schedule.medicationDisplayName}
                      </CardTitle>
                      {schedule.medicationGroupName && (
                        <Badge variant="default">{schedule.medicationGroupName}</Badge>
                      )}
                      <Badge>{SCHEDULE_TYPE_LABELS[schedule.scheduleType]}</Badge>
                      <Badge variant="outline">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatTimeForInput(schedule.plannedTime)}
                      </Badge>
                      {schedule.alarmEnabled ? (
                        <Badge variant="taken">
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          알림 ON
                        </Badge>
                      ) : (
                        <Badge variant="skipped">
                          <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                          알림 OFF
                        </Badge>
                      )}
                    </div>
                    <CardDescription>
                      {schedule.timeSlot && `${TIME_SLOT_LABELS[schedule.timeSlot]} · `}
                      {schedule.scheduleType !== ScheduleType.INTERVAL_HOURS &&
                        schedule.mealTiming &&
                        `${MEAL_TIMING_LABELS[schedule.mealTiming]} · `}
                      {schedule.intervalHours && `${schedule.intervalHours}시간 간격 · `}
                      요일: {schedule.daysOfWeek.map((d) => DAY_OF_WEEK_LABELS[d]).join(', ')} ·{' '}
                      {schedule.startDate}
                      {schedule.endDate ? ` ~ ${schedule.endDate}` : ' ~ 계속'}
                    </CardDescription>
                  </div>

                  {canEdit && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingSchedule(schedule);
                          setModalOpen(true);
                        }}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                        수정
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setDeleteTarget(schedule)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        삭제
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      <ScheduleFormModal
        open={isModalOpen}
        onOpenChange={handleModalOpenChange}
        profileId={profileId}
        medications={medications}
        defaultMedicationId={pendingScheduleMedicationId}
        editingSchedule={effectiveEditingSchedule}
        onSaved={(saved, isNew) => {
          if (Array.isArray(saved)) {
            const firstName = saved[0]?.medicationDisplayName ?? '선택한 약물';
            onFeedback({
              type: 'success',
              text: `'${firstName}' 복약 스케줄 ${saved.length}건 일괄 등록 완료.`,
            });
            return;
          }
          onFeedback({
            type: 'success',
            text: isNew
              ? `'${saved.medicationDisplayName}' 복약 스케줄을 등록했습니다.`
              : `'${saved.medicationDisplayName}' 복약 스케줄을 수정했습니다.`,
          });
        }}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="복약 스케줄 삭제 확인"
        description={
          deleteTarget
            ? `'${deleteTarget.medicationDisplayName}' (${formatTimeForInput(deleteTarget.plannedTime)}) 스케줄을 비활성화합니다.`
            : undefined
        }
      >
        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            autoFocus
            data-autofocus="true"
            onClick={() => setDeleteTarget(null)}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (deleteTarget) {
                deleteMutation.mutate(deleteTarget.scheduleId);
              }
            }}
          >
            {deleteMutation.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
