import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  DatePicker,
  addDaysToDateKey,
  addMonthsToDateKey,
  type DatePickerPreset,
} from '@/components/ui/date-picker';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TimePicker } from '@/components/ui/time-picker';
import { getLocalDateString } from '@/services/intake.service';
import type { Medication } from '@/services/medication.service';
import { formatTimeForInput } from '@/services/profile.service';
import * as scheduleService from '@/services/schedule.service';
import {
  ALL_DAYS_OF_WEEK,
  DAY_OF_WEEK_LABELS,
  MEAL_TIMING_LABELS,
  SCHEDULE_TYPE_LABELS,
  TIME_SLOT_LABELS,
  type DayOfWeek,
  type IntakeSchedule,
} from '@/services/schedule.service';
import { MealTiming, ScheduleType, TimeSlot } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const dayEnum = z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

const scheduleSchema = z
  .object({
    medicationId: z.coerce.number().int().positive('복용 약물을 선택해 주세요.'),
    scheduleType: z.enum([
      ScheduleType.TIME_SLOT,
      ScheduleType.EXACT_TIME,
      ScheduleType.INTERVAL_HOURS,
    ]),
    timeSlot: z
      .union([
        z.enum([TimeSlot.MORNING, TimeSlot.LUNCH, TimeSlot.DINNER, TimeSlot.BEDTIME]),
        z.literal(''),
      ])
      .optional(),
    mealTiming: z
      .union([
        z.enum([
          MealTiming.BEFORE_MEAL,
          MealTiming.AFTER_MEAL,
          MealTiming.WITH_MEAL,
          MealTiming.EMPTY_STOMACH,
          MealTiming.ANYTIME,
        ]),
        z.literal(''),
      ])
      .optional(),
    customPlannedTime: z.string().optional(),
    intervalHours: z.preprocess((value) => {
      if (value === '' || value === null || value === undefined) {
        return undefined;
      }
      return Number(value);
    }, z.number().int('정수로 입력해 주세요.').min(1).max(24).optional()),
    daysOfWeek: z.array(dayEnum).min(1, '최소 1개 이상의 요일을 선택해 주세요.'),
    startDate: z.string().min(1, '시작일을 입력해 주세요.'),
    endDate: z.string().optional(),
    alarmEnabled: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.scheduleType === ScheduleType.TIME_SLOT && !data.timeSlot) {
      ctx.addIssue({
        code: 'custom',
        path: ['timeSlot'],
        message: '생활 슬롯을 선택해 주세요.',
      });
    }

    if (
      data.scheduleType === ScheduleType.EXACT_TIME &&
      (!data.customPlannedTime || !/^\d{2}:\d{2}$/.test(data.customPlannedTime))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['customPlannedTime'],
        message: '정확한 복용 시각(HH:mm)을 입력해 주세요.',
      });
    }

    if (data.scheduleType === ScheduleType.INTERVAL_HOURS) {
      if (!data.customPlannedTime || !/^\d{2}:\d{2}$/.test(data.customPlannedTime)) {
        ctx.addIssue({
          code: 'custom',
          path: ['customPlannedTime'],
          message: '초회 복용 시각(HH:mm)을 입력해 주세요.',
        });
      }
      if (!data.intervalHours || data.intervalHours < 1 || data.intervalHours > 24) {
        ctx.addIssue({
          code: 'custom',
          path: ['intervalHours'],
          message: '복용 간격(1~24시간)을 입력해 주세요.',
        });
      }
    }

    if (data.endDate && data.startDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: '종료일은 시작일 이후여야 합니다.',
      });
    }
  });

type ScheduleFormInput = z.input<typeof scheduleSchema>;
type ScheduleFormValues = z.output<typeof scheduleSchema>;

interface ScheduleFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: number;
  medications: Medication[];
  defaultMedicationId?: number | null;
  editingSchedule?: IntakeSchedule | null;
  onSaved: (schedule: IntakeSchedule, isNew: boolean) => void;
}

export function ScheduleFormModal({
  open,
  onOpenChange,
  profileId,
  medications,
  defaultMedicationId,
  editingSchedule,
  onSaved,
}: ScheduleFormModalProps) {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleFormInput, unknown, ScheduleFormValues>({
    resolver: zodResolver(scheduleSchema),
    mode: 'onTouched',
    defaultValues: {
      medicationId: defaultMedicationId ?? medications[0]?.medicationId ?? 0,
      scheduleType: ScheduleType.TIME_SLOT,
      timeSlot: TimeSlot.MORNING,
      mealTiming: MealTiming.AFTER_MEAL,
      customPlannedTime: '',
      intervalHours: '',
      daysOfWeek: [...ALL_DAYS_OF_WEEK],
      startDate: getLocalDateString(),
      endDate: '',
      alarmEnabled: true,
    },
  });

  const scheduleType = useWatch({ control, name: 'scheduleType' });
  const selectedDays = useWatch({ control, name: 'daysOfWeek' }) ?? [];
  const watchedStartDate = useWatch({ control, name: 'startDate' });

  const todayKey = getLocalDateString();
  const startDatePresets: DatePickerPreset[] = [
    { label: '오늘', value: todayKey },
    { label: '+1주', value: addDaysToDateKey(todayKey, 7) },
    { label: '+2주', value: addDaysToDateKey(todayKey, 14) },
    { label: '+1개월', value: addMonthsToDateKey(todayKey, 1) },
  ];
  const endBaseDate = watchedStartDate || todayKey;
  const endDatePresets: DatePickerPreset[] = [
    { label: '오늘', value: todayKey },
    { label: '+1주', value: addDaysToDateKey(endBaseDate, 7) },
    { label: '+2주', value: addDaysToDateKey(endBaseDate, 14) },
    { label: '+1개월', value: addMonthsToDateKey(endBaseDate, 1) },
    { label: '종료일 없음', value: '' },
  ];

  useEffect(() => {
    if (editingSchedule) {
      reset({
        medicationId: editingSchedule.medicationId,
        scheduleType: editingSchedule.scheduleType,
        timeSlot: editingSchedule.timeSlot ?? TimeSlot.MORNING,
        mealTiming: editingSchedule.mealTiming ?? MealTiming.AFTER_MEAL,
        customPlannedTime:
          editingSchedule.scheduleType === ScheduleType.TIME_SLOT
            ? ''
            : formatTimeForInput(editingSchedule.plannedTime, '08:00'),
        intervalHours: editingSchedule.intervalHours ?? '',
        daysOfWeek: editingSchedule.daysOfWeek,
        startDate: editingSchedule.startDate,
        endDate: editingSchedule.endDate ?? '',
        alarmEnabled: editingSchedule.alarmEnabled,
      });
    } else {
      reset({
        medicationId: defaultMedicationId ?? medications[0]?.medicationId ?? 0,
        scheduleType: ScheduleType.TIME_SLOT,
        timeSlot: TimeSlot.MORNING,
        mealTiming: MealTiming.AFTER_MEAL,
        customPlannedTime: '',
        intervalHours: '',
        daysOfWeek: [...ALL_DAYS_OF_WEEK],
        startDate: getLocalDateString(),
        endDate: '',
        alarmEnabled: true,
      });
    }
  }, [defaultMedicationId, editingSchedule, medications, open, reset]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setServerError(null);
    }
    onOpenChange(nextOpen);
  };

  const toggleDay = (day: DayOfWeek) => {
    const exists = selectedDays.includes(day);
    const next = exists ? selectedDays.filter((d) => d !== day) : [...selectedDays, day];
    setValue('daysOfWeek', next, { shouldValidate: true, shouldDirty: true });
  };

  const onSubmit = async (values: ScheduleFormValues) => {
    setServerError(null);
    const isTimeSlot = values.scheduleType === ScheduleType.TIME_SLOT;
    const isInterval = values.scheduleType === ScheduleType.INTERVAL_HOURS;

    const payload = {
      medicationId: values.medicationId,
      scheduleType: values.scheduleType,
      timeSlot: isTimeSlot && values.timeSlot ? values.timeSlot : null,
      mealTiming: isInterval ? MealTiming.ANYTIME : values.mealTiming ? values.mealTiming : null,
      customPlannedTime: values.customPlannedTime?.trim() ? values.customPlannedTime.trim() : null,
      intervalHours: isInterval ? (values.intervalHours ?? null) : null,
      daysOfWeek: values.daysOfWeek,
      startDate: values.startDate,
      endDate: values.endDate?.trim() ? values.endDate.trim() : null,
      alarmEnabled: values.alarmEnabled,
    };

    try {
      let saved: IntakeSchedule;
      if (editingSchedule) {
        const { medicationId: _omitMedId, ...updatePayload } = payload;
        saved = await scheduleService.updateSchedule(
          profileId,
          editingSchedule.scheduleId,
          updatePayload,
        );
      } else {
        saved = await scheduleService.createSchedule(profileId, payload);
      }

      // 스케줄 변경 시 스케줄 목록과 당일 복약 체크리스트(intake-logs) 캐시 즉시 무효화
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
        queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
      ]);

      onSaved(saved, !editingSchedule);
      handleDialogOpenChange(false);
    } catch (error) {
      setServerError(getErrorMessage(error, '스케줄 저장에 실패했습니다.'));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={editingSchedule ? '복약 스케줄 수정' : '하이브리드 복약 스케줄 등록'}
      description="생활 슬롯, 절대 시각 또는 시간 간격 방식으로 복약 알림을 설정합니다."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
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
          <Label htmlFor="schedule-medication">복용 약물</Label>
          <select
            id="schedule-medication"
            disabled={Boolean(editingSchedule)}
            className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
            {...register('medicationId')}
          >
            {medications.map((med) => (
              <option key={med.medicationId} value={med.medicationId}>
                {med.displayName}
              </option>
            ))}
          </select>
          {errors.medicationId && (
            <p className="text-sm font-medium text-missed-fg">{errors.medicationId.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="schedule-type">스케줄 유형</Label>
          <select
            id="schedule-type"
            className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            {...register('scheduleType')}
          >
            {Object.entries(SCHEDULE_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {scheduleType === ScheduleType.TIME_SLOT && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-time-slot">생활 슬롯</Label>
              <select
                id="schedule-time-slot"
                className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                {...register('timeSlot')}
              >
                {Object.entries(TIME_SLOT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {errors.timeSlot && (
                <p className="text-sm font-medium text-missed-fg">{errors.timeSlot.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="schedule-meal-timing">식전/식후 오프셋</Label>
              <select
                id="schedule-meal-timing"
                className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                {...register('mealTiming')}
              >
                {Object.entries(MEAL_TIMING_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="schedule-custom-time">사용자 지정 시각 (선택)</Label>
              <Controller
                control={control}
                name="customPlannedTime"
                render={({ field }) => (
                  <TimePicker
                    id="schedule-custom-time"
                    labelPrefix="사용자 지정"
                    allowClear
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              <p className="text-xs text-caption">
                비워 두면 프로필 슬롯 기본 시각과 식전/식후 오프셋으로 자동 계산됩니다.
              </p>
            </div>
          </div>
        )}

        {scheduleType === ScheduleType.EXACT_TIME && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-exact-time">복용 시각 (HH:mm)</Label>
              <Controller
                control={control}
                name="customPlannedTime"
                render={({ field }) => (
                  <TimePicker
                    id="schedule-exact-time"
                    labelPrefix="복용"
                    ariaInvalid={Boolean(errors.customPlannedTime)}
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.customPlannedTime && (
                <p className="text-sm font-medium text-missed-fg">
                  {errors.customPlannedTime.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="schedule-exact-meal">복용 시점 (선택)</Label>
              <select
                id="schedule-exact-meal"
                className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                {...register('mealTiming')}
              >
                {Object.entries(MEAL_TIMING_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {scheduleType === ScheduleType.INTERVAL_HOURS && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-interval-start">초회 복용 시각 (HH:mm)</Label>
              <Controller
                control={control}
                name="customPlannedTime"
                render={({ field }) => (
                  <TimePicker
                    id="schedule-interval-start"
                    labelPrefix="초회 복용"
                    ariaInvalid={Boolean(errors.customPlannedTime)}
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.customPlannedTime && (
                <p className="text-sm font-medium text-missed-fg">
                  {errors.customPlannedTime.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="schedule-interval-hours">복용 간격 (시간)</Label>
              <Input
                id="schedule-interval-hours"
                type="number"
                min={1}
                max={24}
                placeholder="예: 8"
                aria-invalid={Boolean(errors.intervalHours)}
                {...register('intervalHours')}
              />
              {errors.intervalHours && (
                <p className="text-sm font-medium text-missed-fg">
                  {errors.intervalHours.message}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label>복용 요일</Label>
          <div className="flex flex-wrap gap-1.5">
            {ALL_DAYS_OF_WEEK.map((day) => {
              const checked = selectedDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  aria-pressed={checked}
                  className={
                    checked
                      ? 'min-h-11 min-w-11 cursor-pointer rounded-xl border border-primary bg-sage px-3 text-sm font-semibold text-sage-foreground'
                      : 'min-h-11 min-w-11 cursor-pointer rounded-xl border border-border bg-surface px-3 text-sm font-medium text-muted-foreground hover:bg-subtle'
                  }
                >
                  {DAY_OF_WEEK_LABELS[day]}
                </button>
              );
            })}
          </div>
          {errors.daysOfWeek && (
            <p className="text-sm font-medium text-missed-fg">{errors.daysOfWeek.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="schedule-start-date">시작일</Label>
            <Controller
              control={control}
              name="startDate"
              render={({ field }) => (
                <DatePicker
                  id="schedule-start-date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ariaInvalid={Boolean(errors.startDate)}
                  presets={startDatePresets}
                />
              )}
            />
            {errors.startDate && (
              <p className="text-sm font-medium text-missed-fg">{errors.startDate.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="schedule-end-date">종료일 (선택)</Label>
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => (
                <DatePicker
                  id="schedule-end-date"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  allowClear
                  placeholder="종료일 없음"
                  ariaInvalid={Boolean(errors.endDate)}
                  presets={endDatePresets}
                />
              )}
            />
            {errors.endDate && (
              <p className="text-sm font-medium text-missed-fg">{errors.endDate.message}</p>
            )}
          </div>
        </div>

        <label
          htmlFor="schedule-alarm-enabled"
          className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border-subtle bg-subtle px-4 py-2.5"
        >
          <span className="text-sm font-semibold text-foreground">푸시 복약 알림 활성화</span>
          <input
            id="schedule-alarm-enabled"
            type="checkbox"
            className="h-5 w-5 cursor-pointer"
            {...register('alarmEnabled')}
          />
        </label>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => handleDialogOpenChange(false)}>
            취소
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? '저장 중...' : editingSchedule ? '스케줄 수정' : '스케줄 등록'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
