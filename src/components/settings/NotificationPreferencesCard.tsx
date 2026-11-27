import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Moon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { SettingsFormSkeleton } from '@/components/ui/skeleton';
import { TimePicker } from '@/components/ui/time-picker';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import * as notificationService from '@/services/notification.service';
import type {
  NotificationPreferences,
  UpdateNotificationPreferencesRequest,
} from '@/services/notification.service';
import { formatTimeForInput } from '@/services/profile.service';

interface PreferencesFormState {
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  receiveIntakeReminder: boolean;
  receiveMissedAlert: boolean;
  receiveCaregiverTakenAlert: boolean;
  receiveLowStockAlert: boolean;
}

const DEFAULT_FORM_STATE: PreferencesFormState = {
  quietHoursEnabled: false,
  quietStartTime: '22:00',
  quietEndTime: '07:00',
  receiveIntakeReminder: true,
  receiveMissedAlert: true,
  receiveCaregiverTakenAlert: true,
  receiveLowStockAlert: true,
};

function toFormState(prefs: NotificationPreferences): PreferencesFormState {
  return {
    quietHoursEnabled: prefs.quietHoursEnabled,
    quietStartTime: prefs.quietStartTime ? formatTimeForInput(prefs.quietStartTime) : '22:00',
    quietEndTime: prefs.quietEndTime ? formatTimeForInput(prefs.quietEndTime) : '07:00',
    receiveIntakeReminder: prefs.receiveIntakeReminder,
    receiveMissedAlert: prefs.receiveMissedAlert,
    receiveCaregiverTakenAlert: prefs.receiveCaregiverTakenAlert,
    receiveLowStockAlert: prefs.receiveLowStockAlert,
  };
}

/**
 * 방해 금지 시간(자정 경계 지원) 및 4개 알림 유형별 수신 세부 설정 카드.
 */
export function NotificationPreferencesCard() {
  const queryClient = useQueryClient();
  const [draftState, setDraftState] = useState<PreferencesFormState | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const preferencesQuery = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: notificationService.getNotificationPreferences,
  });

  const formState: PreferencesFormState =
    draftState ??
    (preferencesQuery.data ? toFormState(preferencesQuery.data) : DEFAULT_FORM_STATE);

  const updateFormState = (updater: (prev: PreferencesFormState) => PreferencesFormState) => {
    setDraftState((prev) =>
      updater(
        prev ?? (preferencesQuery.data ? toFormState(preferencesQuery.data) : DEFAULT_FORM_STATE),
      ),
    );
  };

  const updateMutation = useMutation({
    mutationFn: async (payload: UpdateNotificationPreferencesRequest) => {
      const offlineMessage = assertOnlineForUnsupportedAction('알림 세부 설정 저장');
      if (offlineMessage) {
        throw new Error(offlineMessage);
      }
      return notificationService.updateNotificationPreferences(payload);
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ['notifications', 'preferences'] });
      const previousPreferences = queryClient.getQueryData<NotificationPreferences>([
        'notifications',
        'preferences',
      ]);
      const previousDraft = draftState ?? formState;

      if (previousPreferences) {
        const optimisticPreferences: NotificationPreferences = {
          ...previousPreferences,
          quietHoursEnabled: payload.quietHoursEnabled ?? previousPreferences.quietHoursEnabled,
          quietStartTime:
            payload.quietStartTime !== undefined
              ? payload.quietStartTime
              : previousPreferences.quietStartTime,
          quietEndTime:
            payload.quietEndTime !== undefined
              ? payload.quietEndTime
              : previousPreferences.quietEndTime,
          receiveIntakeReminder:
            payload.receiveIntakeReminder ?? previousPreferences.receiveIntakeReminder,
          receiveMissedAlert: payload.receiveMissedAlert ?? previousPreferences.receiveMissedAlert,
          receiveCaregiverTakenAlert:
            payload.receiveCaregiverTakenAlert ?? previousPreferences.receiveCaregiverTakenAlert,
          receiveLowStockAlert:
            payload.receiveLowStockAlert ?? previousPreferences.receiveLowStockAlert,
        };
        queryClient.setQueryData(['notifications', 'preferences'], optimisticPreferences);
        setDraftState(null);
      }

      return { previousPreferences, previousDraft };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['notifications', 'preferences'], updated);
      setDraftState(null);
      setValidationError(null);
      setFeedback({ type: 'success', text: '알림 세부 설정 및 방해 금지 시간이 저장되었습니다.' });
    },
    onError: (error, _payload, context) => {
      if (context) {
        if (context.previousPreferences !== undefined) {
          queryClient.setQueryData(['notifications', 'preferences'], context.previousPreferences);
        }
        setDraftState(context.previousDraft);
      }
      setFeedback({
        type: 'error',
        text: getOfflineWriteErrorMessage(
          error,
          '알림 세부 설정 저장',
          '알림 세부 설정을 저장하지 못했습니다.',
        ),
      });
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications', 'preferences'] }),
        queryClient.invalidateQueries({ queryKey: ['users', 'me'] }),
      ]);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setValidationError(null);

    if (formState.quietHoursEnabled) {
      if (!formState.quietStartTime || !formState.quietEndTime) {
        setValidationError('방해 금지 시작 시각과 종료 시각을 모두 선택해 주세요.');
        return;
      }
      if (formState.quietStartTime === formState.quietEndTime) {
        setValidationError('방해 금지 시작 시각과 종료 시각은 서로 다르게 설정해 주세요.');
        return;
      }
    }

    updateMutation.mutate({
      quietHoursEnabled: formState.quietHoursEnabled,
      quietStartTime: formState.quietHoursEnabled ? formState.quietStartTime : null,
      quietEndTime: formState.quietHoursEnabled ? formState.quietEndTime : null,
      receiveIntakeReminder: formState.receiveIntakeReminder,
      receiveMissedAlert: formState.receiveMissedAlert,
      receiveCaregiverTakenAlert: formState.receiveCaregiverTakenAlert,
      receiveLowStockAlert: formState.receiveLowStockAlert,
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Moon className="h-5 w-5 shrink-0 text-icon-brand" aria-hidden="true" />
          <CardTitle id="settings-notification-prefs-heading">
            알림 세부 설정 및 방해 금지 시간
          </CardTitle>
        </div>
        <CardDescription>
          야간 방해 금지 시간(예: 22:00 ~ 07:00)과 알림 유형별 수신 여부를 세밀하게 조절합니다.
          방해 금지 시간에도 인앱 알림 이력함에는 기록이 남습니다.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {preferencesQuery.isLoading ? (
          <SettingsFormSkeleton label="알림 세부 설정을 불러오는 중..." fields={4} />
        ) : preferencesQuery.isError ? (
          <p role="alert" className="text-sm font-medium text-missed-fg">
            알림 세부 설정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
          </p>
        ) : (
          <form
            aria-labelledby="settings-notification-prefs-heading"
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5"
          >
            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={
                  feedback.type === 'success'
                    ? 'flex items-center gap-2 rounded-xl border border-taken-border bg-taken-bg px-4 py-3 text-sm font-medium text-taken-fg'
                    : 'flex items-center gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg'
                }
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 break-words">{feedback.text}</span>
              </div>
            )}

            <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle/50 p-4">
              <label
                htmlFor="settings-quiet-hours-enabled"
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-semibold text-foreground">
                    방해 금지 시간 사용
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    설정한 시간대에는 기기 푸시 알림을 보내지 않습니다. 자정을 넘는 구간(예: 22:00 ~
                    07:00)도 지원합니다.
                  </span>
                </div>
                <input
                  id="settings-quiet-hours-enabled"
                  type="checkbox"
                  checked={formState.quietHoursEnabled}
                  onChange={(event) => {
                    setValidationError(null);
                    updateFormState((prev) => ({
                      ...prev,
                      quietHoursEnabled: event.target.checked,
                    }));
                  }}
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
              </label>

              {formState.quietHoursEnabled && (
                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="settings-quiet-start">방해 금지 시작 시각</Label>
                    <TimePicker
                      id="settings-quiet-start"
                      labelPrefix="방해 금지 시작 시각"
                      value={formState.quietStartTime}
                      onChange={(nextValue) => {
                        setValidationError(null);
                        updateFormState((prev) => ({ ...prev, quietStartTime: nextValue }));
                      }}
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="settings-quiet-end">방해 금지 종료 시각</Label>
                    <TimePicker
                      id="settings-quiet-end"
                      labelPrefix="방해 금지 종료 시각"
                      value={formState.quietEndTime}
                      onChange={(nextValue) => {
                        setValidationError(null);
                        updateFormState((prev) => ({ ...prev, quietEndTime: nextValue }));
                      }}
                    />
                  </div>
                </div>
              )}

              {validationError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{validationError}</span>
                </p>
              )}
            </div>

            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-foreground">알림 유형별 수신 설정</legend>

              <label
                htmlFor="settings-pref-intake-reminder"
                className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    정시 복약 알림 · 다시 알림
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    예정된 복용 시간과 다시 알림 시각에 알림을 받습니다.
                  </span>
                </div>
                <input
                  id="settings-pref-intake-reminder"
                  type="checkbox"
                  checked={formState.receiveIntakeReminder}
                  onChange={(event) =>
                    updateFormState((prev) => ({
                      ...prev,
                      receiveIntakeReminder: event.target.checked,
                    }))
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
              </label>

              <label
                htmlFor="settings-pref-missed-alert"
                className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    미복용 보호자 케어 알림
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    유예 시간이 지나도 복약이 완료되지 않았을 때 알림을 받습니다.
                  </span>
                </div>
                <input
                  id="settings-pref-missed-alert"
                  type="checkbox"
                  checked={formState.receiveMissedAlert}
                  onChange={(event) =>
                    updateFormState((prev) => ({
                      ...prev,
                      receiveMissedAlert: event.target.checked,
                    }))
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
              </label>

              <label
                htmlFor="settings-pref-caregiver-taken"
                className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    가족 대리 복약 완료 알림
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    다른 보호자가 복약을 완료 체크했을 때 실시간으로 안내받습니다.
                  </span>
                </div>
                <input
                  id="settings-pref-caregiver-taken"
                  type="checkbox"
                  checked={formState.receiveCaregiverTakenAlert}
                  onChange={(event) =>
                    updateFormState((prev) => ({
                      ...prev,
                      receiveCaregiverTakenAlert: event.target.checked,
                    }))
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
              </label>

              <label
                htmlFor="settings-pref-low-stock"
                className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-subtle px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    약물 소진 임박 알림
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    약물 잔여 수량이 부족해 소진이 임박했을 때 알림을 받습니다.
                  </span>
                </div>
                <input
                  id="settings-pref-low-stock"
                  type="checkbox"
                  checked={formState.receiveLowStockAlert}
                  onChange={(event) =>
                    updateFormState((prev) => ({
                      ...prev,
                      receiveLowStockAlert: event.target.checked,
                    }))
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
              </label>
            </fieldset>

            <Button type="submit" disabled={updateMutation.isPending} aria-busy={updateMutation.isPending}>
              {updateMutation.isPending ? '저장 중...' : '알림 세부 설정 저장'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
