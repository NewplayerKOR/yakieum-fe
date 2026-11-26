import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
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
import { OfflineNotice } from '@/components/ui/offline-notice';
import {
  assertOnlineForUnsupportedAction,
  getOfflineWriteErrorMessage,
} from '@/lib/offline-write-guard';
import { getLocalDateString } from '@/services/intake.service';
import { isExternalMedication, type Medication } from '@/services/medication.service';
import { formatTimeForInput } from '@/services/profile.service';
import * as scheduleService from '@/services/schedule.service';
import {
  ALL_DAYS_OF_WEEK,
  DAY_OF_WEEK_LABELS,
  MAX_BATCH_SCHEDULES,
  MEAL_TIMING_LABELS,
  SCHEDULE_TYPE_LABELS,
  TIME_SLOT_LABELS,
  type CreateScheduleRequest,
  type DayOfWeek,
  type IntakeSchedule,
} from '@/services/schedule.service';
import { MealTiming, ScheduleType, TimeSlot } from '@/types/enums';

const dayEnum = z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
const timeSlotEnum = z.enum([
  TimeSlot.MORNING,
  TimeSlot.LUNCH,
  TimeSlot.DINNER,
  TimeSlot.BEDTIME,
]);

const ALL_TIME_SLOTS: readonly TimeSlot[] = [
  TimeSlot.MORNING,
  TimeSlot.LUNCH,
  TimeSlot.DINNER,
  TimeSlot.BEDTIME,
];

const scheduleSchema = z
  .object({
    mode: z.enum(['create', 'edit']),
    medicationId: z.coerce.number().int().positive('복용 약물을 선택해 주세요.'),
    scheduleType: z.enum([
      ScheduleType.TIME_SLOT,
      ScheduleType.EXACT_TIME,
      ScheduleType.INTERVAL_HOURS,
    ]),
    timeSlot: z.union([timeSlotEnum, z.literal('')]).optional(),
    timeSlots: z.array(timeSlotEnum).optional(),
    slotCustomTimes: z.record(z.string(), z.string()).optional(),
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
    exactTimes: z.array(z.string()).optional(),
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
    if (data.scheduleType === ScheduleType.TIME_SLOT) {
      if (data.mode === 'edit') {
        if (!data.timeSlot) {
          ctx.addIssue({
            code: 'custom',
            path: ['timeSlot'],
            message: '생활 슬롯을 선택해 주세요.',
          });
        }
      } else {
        const slots = data.timeSlots ?? [];
        if (slots.length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['timeSlots'],
            message: '최소 1개 이상의 생활 슬롯을 선택해 주세요.',
          });
        } else if (slots.length > MAX_BATCH_SCHEDULES) {
          ctx.addIssue({
            code: 'custom',
            path: ['timeSlots'],
            message: `최대 ${MAX_BATCH_SCHEDULES}건까지 일괄 등록할 수 있습니다.`,
          });
        }

        for (const slot of slots) {
          const customTime = data.slotCustomTimes?.[slot]?.trim();
          if (customTime && !/^\d{2}:\d{2}$/.test(customTime)) {
            ctx.addIssue({
              code: 'custom',
              path: ['slotCustomTimes', slot],
              message: '정확한 시각(HH:mm)을 입력해 주세요.',
            });
          }
        }
      }
    }

    if (data.scheduleType === ScheduleType.EXACT_TIME) {
      if (data.mode === 'edit') {
        if (!data.customPlannedTime || !/^\d{2}:\d{2}$/.test(data.customPlannedTime)) {
          ctx.addIssue({
            code: 'custom',
            path: ['customPlannedTime'],
            message: '정확한 복용 시각(HH:mm)을 입력해 주세요.',
          });
        }
      } else {
        const times = data.exactTimes ?? [];
        if (times.length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['exactTimes'],
            message: '정확한 복용 시각(HH:mm)을 입력해 주세요.',
          });
        } else if (times.length > MAX_BATCH_SCHEDULES) {
          ctx.addIssue({
            code: 'custom',
            path: ['exactTimes'],
            message: `최대 ${MAX_BATCH_SCHEDULES}건까지 일괄 등록할 수 있습니다.`,
          });
        }

        const seen = new Set<string>();
        times.forEach((raw, index) => {
          const trimmed = raw.trim();
          if (!trimmed || !/^\d{2}:\d{2}$/.test(trimmed)) {
            ctx.addIssue({
              code: 'custom',
              path: ['exactTimes', index],
              message: '정확한 복용 시각(HH:mm)을 입력해 주세요.',
            });
            return;
          }
          if (seen.has(trimmed)) {
            ctx.addIssue({
              code: 'custom',
              path: ['exactTimes', index],
              message: '중복된 복용 시각은 함께 등록할 수 없습니다.',
            });
            return;
          }
          seen.add(trimmed);
        });
      }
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
  onSaved: (schedule: IntakeSchedule | IntakeSchedule[], isNew: boolean) => void;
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
  const isEditMode = Boolean(editingSchedule);

  const defaultMedication = useMemo(() => {
    const targetId = defaultMedicationId ?? medications[0]?.medicationId ?? 0;
    return medications.find((med) => med.medicationId === targetId) ?? null;
  }, [defaultMedicationId, medications]);

  const resolveDefaultMealTiming = (med: Medication | null | undefined): MealTiming =>
    isExternalMedication(med) ? MealTiming.ANYTIME : MealTiming.AFTER_MEAL;

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors, isSubmitting, submitCount, dirtyFields },
  } = useForm<ScheduleFormInput, unknown, ScheduleFormValues>({
    resolver: zodResolver(scheduleSchema),
    mode: 'onTouched',
    defaultValues: {
      mode: isEditMode ? 'edit' : 'create',
      medicationId: defaultMedicationId ?? medications[0]?.medicationId ?? 0,
      scheduleType: ScheduleType.TIME_SLOT,
      timeSlot: TimeSlot.MORNING,
      timeSlots: [TimeSlot.MORNING],
      slotCustomTimes: {},
      mealTiming: resolveDefaultMealTiming(defaultMedication),
      customPlannedTime: '',
      exactTimes: [''],
      intervalHours: '',
      daysOfWeek: [...ALL_DAYS_OF_WEEK],
      startDate: getLocalDateString(),
      endDate: '',
      alarmEnabled: true,
    },
  });

  const watchedMedicationId = useWatch({ control, name: 'medicationId' });
  const scheduleType = useWatch({ control, name: 'scheduleType' });
  const selectedDays = useWatch({ control, name: 'daysOfWeek' }) ?? [];
  const watchedTimeSlots = useWatch({ control, name: 'timeSlots' });
  const slotCustomTimes = useWatch({ control, name: 'slotCustomTimes' }) ?? {};
  const watchedExactTimes = useWatch({ control, name: 'exactTimes' });
  const watchedStartDate = useWatch({ control, name: 'startDate' });

  const selectedTimeSlots = useMemo(() => watchedTimeSlots ?? [], [watchedTimeSlots]);
  const exactTimes = useMemo(() => watchedExactTimes ?? [''], [watchedExactTimes]);
  const selectedSlotsOrdered = useMemo(
    () => ALL_TIME_SLOTS.filter((slot) => selectedTimeSlots.includes(slot)),
    [selectedTimeSlots],
  );
  const batchScheduleCount =
    isEditMode
      ? 1
      : scheduleType === ScheduleType.TIME_SLOT
        ? selectedSlotsOrdered.length
        : scheduleType === ScheduleType.EXACT_TIME
          ? exactTimes.length
          : 1;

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

  const prevOpenRef = useRef(false);
  const prevEditingScheduleIdRef = useRef<number | null>(null);

  useEffect(() => {
    const currentEditingId = editingSchedule?.scheduleId ?? null;
    const justOpened = open && !prevOpenRef.current;
    const editingTargetChanged = open && prevEditingScheduleIdRef.current !== currentEditingId;

    prevOpenRef.current = open;
    prevEditingScheduleIdRef.current = currentEditingId;

    if (!open) {
      return;
    }

    // 모달이 열린 뒤 medications 백그라운드 재조회가 일어나도 사용자 입력값을 초기화하지 않는다.
    if (!justOpened && !editingTargetChanged) {
      if (!editingSchedule && getValues('medicationId') === 0) {
        const fallbackMedicationId = defaultMedicationId ?? medications[0]?.medicationId ?? 0;
        if (fallbackMedicationId > 0) {
          setValue('medicationId', fallbackMedicationId);
        }
      }
      return;
    }

    if (editingSchedule) {
      reset({
        mode: 'edit',
        medicationId: editingSchedule.medicationId,
        scheduleType: editingSchedule.scheduleType,
        timeSlot: editingSchedule.timeSlot ?? TimeSlot.MORNING,
        timeSlots: [editingSchedule.timeSlot ?? TimeSlot.MORNING],
        slotCustomTimes: {},
        mealTiming: editingSchedule.mealTiming ?? MealTiming.AFTER_MEAL,
        customPlannedTime:
          editingSchedule.scheduleType === ScheduleType.TIME_SLOT
            ? ''
            : formatTimeForInput(editingSchedule.plannedTime, '08:00'),
        exactTimes: [''],
        intervalHours: editingSchedule.intervalHours ?? '',
        daysOfWeek: editingSchedule.daysOfWeek,
        startDate: editingSchedule.startDate,
        endDate: editingSchedule.endDate ?? '',
        alarmEnabled: editingSchedule.alarmEnabled,
      });
    } else {
      const initialMedicationId = defaultMedicationId ?? medications[0]?.medicationId ?? 0;
      const initialMedication = medications.find((med) => med.medicationId === initialMedicationId);
      reset({
        mode: 'create',
        medicationId: initialMedicationId,
        scheduleType: ScheduleType.TIME_SLOT,
        timeSlot: TimeSlot.MORNING,
        timeSlots: [TimeSlot.MORNING],
        slotCustomTimes: {},
        mealTiming: isExternalMedication(initialMedication)
          ? MealTiming.ANYTIME
          : MealTiming.AFTER_MEAL,
        customPlannedTime: '',
        exactTimes: [''],
        intervalHours: '',
        daysOfWeek: [...ALL_DAYS_OF_WEEK],
        startDate: getLocalDateString(),
        endDate: '',
        alarmEnabled: true,
      });
    }
  }, [defaultMedicationId, editingSchedule, getValues, medications, open, reset, setValue]);

  const prevSelectedMedIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!open || isEditMode) {
      prevSelectedMedIdRef.current = null;
      return;
    }
    const numericId = Number(watchedMedicationId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return;
    }
    if (prevSelectedMedIdRef.current === null) {
      prevSelectedMedIdRef.current = numericId;
      return;
    }
    if (prevSelectedMedIdRef.current === numericId) {
      return;
    }
    prevSelectedMedIdRef.current = numericId;
    if (dirtyFields.mealTiming) {
      return;
    }
    const nextMed = medications.find((med) => med.medicationId === numericId);
    setValue(
      'mealTiming',
      isExternalMedication(nextMed) ? MealTiming.ANYTIME : MealTiming.AFTER_MEAL,
      { shouldDirty: false },
    );
  }, [dirtyFields.mealTiming, isEditMode, medications, open, setValue, watchedMedicationId]);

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

  const toggleTimeSlot = (slot: TimeSlot) => {
    const exists = selectedTimeSlots.includes(slot);
    const next = exists
      ? selectedTimeSlots.filter((item) => item !== slot)
      : ALL_TIME_SLOTS.filter((item) => item === slot || selectedTimeSlots.includes(item));
    setValue('timeSlots', next, { shouldValidate: true, shouldDirty: true });
  };

  const updateSlotCustomTime = (slot: TimeSlot, value: string) => {
    setValue(
      'slotCustomTimes',
      { ...slotCustomTimes, [slot]: value },
      { shouldValidate: true, shouldDirty: true },
    );
  };

  const updateExactTime = (index: number, value: string) => {
    const next = exactTimes.map((item, idx) => (idx === index ? value : item));
    setValue('exactTimes', next, { shouldValidate: true, shouldDirty: true });
  };

  const addExactTime = () => {
    if (exactTimes.length >= MAX_BATCH_SCHEDULES) {
      return;
    }
    setValue('exactTimes', [...exactTimes, ''], { shouldDirty: true });
  };

  const removeExactTime = (index: number) => {
    if (exactTimes.length <= 1) {
      return;
    }
    const next = exactTimes.filter((_, idx) => idx !== index);
    setValue('exactTimes', next, { shouldValidate: true, shouldDirty: true });
  };

  const invalidateScheduleDependents = async () => {
    // 스케줄 변경 시 스케줄 목록과 당일 복약 체크리스트(intake-logs) 캐시 즉시 무효화
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['schedules', profileId] }),
      queryClient.invalidateQueries({ queryKey: ['intake-logs', profileId] }),
    ]);
  };

  const onSubmit = async (values: ScheduleFormValues) => {
    setServerError(null);
    const actionLabel = editingSchedule ? '복약 스케줄 수정' : '복약 스케줄 등록';
    const offlineMessage = assertOnlineForUnsupportedAction(actionLabel);
    if (offlineMessage) {
      setServerError(offlineMessage);
      return;
    }

    if (editingSchedule) {
      const isTimeSlot = values.scheduleType === ScheduleType.TIME_SLOT;
      const isInterval = values.scheduleType === ScheduleType.INTERVAL_HOURS;
      const updatePayload = {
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
        const saved = await scheduleService.updateSchedule(
          profileId,
          editingSchedule.scheduleId,
          updatePayload,
        );
        await invalidateScheduleDependents();
        onSaved(saved, false);
        handleDialogOpenChange(false);
      } catch (error) {
        setServerError(
          getOfflineWriteErrorMessage(error, '복약 스케줄 수정', '스케줄 저장에 실패했습니다.'),
        );
      }
      return;
    }

    const commonEndDate = values.endDate?.trim() ? values.endDate.trim() : null;
    const mealTiming = values.mealTiming ? values.mealTiming : null;
    let schedulesToCreate: CreateScheduleRequest[] = [];

    if (values.scheduleType === ScheduleType.TIME_SLOT) {
      const slots = ALL_TIME_SLOTS.filter((slot) => (values.timeSlots ?? []).includes(slot));
      schedulesToCreate = slots.map((slot) => ({
        medicationId: values.medicationId,
        scheduleType: ScheduleType.TIME_SLOT,
        timeSlot: slot,
        mealTiming,
        customPlannedTime: values.slotCustomTimes?.[slot]?.trim() || null,
        intervalHours: null,
        daysOfWeek: values.daysOfWeek,
        startDate: values.startDate,
        endDate: commonEndDate,
        alarmEnabled: values.alarmEnabled,
      }));
    } else if (values.scheduleType === ScheduleType.EXACT_TIME) {
      schedulesToCreate = (values.exactTimes ?? []).map((time) => ({
        medicationId: values.medicationId,
        scheduleType: ScheduleType.EXACT_TIME,
        timeSlot: null,
        mealTiming,
        customPlannedTime: time.trim(),
        intervalHours: null,
        daysOfWeek: values.daysOfWeek,
        startDate: values.startDate,
        endDate: commonEndDate,
        alarmEnabled: values.alarmEnabled,
      }));
    } else {
      schedulesToCreate = [
        {
          medicationId: values.medicationId,
          scheduleType: ScheduleType.INTERVAL_HOURS,
          timeSlot: null,
          mealTiming: MealTiming.ANYTIME,
          customPlannedTime: values.customPlannedTime?.trim()
            ? values.customPlannedTime.trim()
            : null,
          intervalHours: values.intervalHours ?? null,
          daysOfWeek: values.daysOfWeek,
          startDate: values.startDate,
          endDate: commonEndDate,
          alarmEnabled: values.alarmEnabled,
        },
      ];
    }

    if (schedulesToCreate.length > MAX_BATCH_SCHEDULES) {
      setServerError(`최대 ${MAX_BATCH_SCHEDULES}건까지 일괄 등록할 수 있습니다.`);
      return;
    }

    const isBatchRequest = schedulesToCreate.length >= 2;
    try {
      if (isBatchRequest) {
        const result = await scheduleService.createSchedulesBatch(profileId, {
          schedules: schedulesToCreate,
        });
        await invalidateScheduleDependents();
        onSaved(result.schedules, true);
      } else {
        const saved = await scheduleService.createSchedule(profileId, schedulesToCreate[0]);
        await invalidateScheduleDependents();
        onSaved(saved, true);
      }
      handleDialogOpenChange(false);
    } catch (error) {
      const baseMessage = getOfflineWriteErrorMessage(
        error,
        '복약 스케줄 등록',
        '스케줄 저장에 실패했습니다.',
      );
      setServerError(
        isBatchRequest
          ? `${baseMessage} (원자적 일괄 등록 오류로 전체 항목이 저장되지 않고 롤백되었습니다.)`
          : baseMessage,
      );
    }
  };

  const exactErrors = errors.exactTimes as
    | (Record<number, { message?: string }> & { message?: string })
    | undefined;
  const slotCustomTimeErrors = errors.slotCustomTimes as
    | Record<string, { message?: string } | undefined>
    | undefined;

  useEffect(() => {
    if (!open || submitCount === 0) {
      return;
    }
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && activeEl.getAttribute('aria-invalid') === 'true') {
      return;
    }

    if (errors.timeSlots) {
      document.getElementById('schedule-time-slots-group')?.querySelector<HTMLElement>('input')?.focus();
      return;
    }
    if (errors.slotCustomTimes && typeof errors.slotCustomTimes === 'object') {
      const failedSlot = selectedSlotsOrdered.find((slot) =>
        Boolean((errors.slotCustomTimes as Record<string, unknown>)[slot]),
      );
      if (failedSlot) {
        const targetId =
          selectedSlotsOrdered.length <= 1
            ? 'schedule-custom-time'
            : `schedule-custom-time-${failedSlot}`;
        document.getElementById(targetId)?.focus();
        return;
      }
    }
    if (errors.exactTimes && typeof errors.exactTimes === 'object') {
      const failedIdx = exactTimes.findIndex((_, index) =>
        Boolean((errors.exactTimes as Record<number, unknown>)[index]),
      );
      const targetId = failedIdx > 0 ? `schedule-exact-time-${failedIdx}` : 'schedule-exact-time';
      document.getElementById(targetId)?.focus();
      return;
    }
    if (errors.daysOfWeek) {
      document.getElementById('schedule-days-group')?.querySelector<HTMLElement>('button')?.focus();
    }
  }, [errors.daysOfWeek, errors.exactTimes, errors.slotCustomTimes, errors.timeSlots, exactTimes, open, selectedSlotsOrdered, submitCount]);

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={editingSchedule ? '복약 스케줄 수정' : '하이브리드 복약 스케줄 등록'}
      description="생활 슬롯, 절대 시각 또는 시간 간격 방식으로 복약 알림을 설정합니다."
      className="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <OfflineNotice actionLabel={editingSchedule ? '복약 스케줄 수정' : '복약 스케줄 등록'} />

        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{serverError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="schedule-medication">복용 약물</Label>
          <select
            id="schedule-medication"
            autoFocus={!editingSchedule}
            data-autofocus={!editingSchedule ? 'true' : undefined}
            disabled={Boolean(editingSchedule)}
            aria-invalid={Boolean(errors.medicationId)}
            aria-describedby={errors.medicationId ? 'schedule-medication-error' : undefined}
            className="flex min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
            {...register('medicationId')}
          >
            {medications.map((med) => (
              <option key={med.medicationId} value={med.medicationId}>
                {med.groupName ? `[${med.groupName}] ${med.displayName}` : med.displayName}
              </option>
            ))}
          </select>
          {errors.medicationId && (
            <p id="schedule-medication-error" className="text-sm font-medium text-missed-fg">
              {errors.medicationId.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="schedule-type">스케줄 유형</Label>
          <select
            id="schedule-type"
            autoFocus={Boolean(editingSchedule)}
            data-autofocus={editingSchedule ? 'true' : undefined}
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

        {scheduleType === ScheduleType.TIME_SLOT &&
          (isEditMode ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="schedule-time-slot">생활 슬롯</Label>
                <select
                  id="schedule-time-slot"
                  aria-invalid={Boolean(errors.timeSlot)}
                  aria-describedby={errors.timeSlot ? 'schedule-time-slot-error' : undefined}
                  className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  {...register('timeSlot')}
                >
                  {Object.entries(TIME_SLOT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                {errors.timeSlot && (
                  <p id="schedule-time-slot-error" className="text-sm font-medium text-missed-fg">
                    {errors.timeSlot.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="schedule-meal-timing">식전/식후 오프셋</Label>
                <select
                  id="schedule-meal-timing"
                  className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  {...register('mealTiming')}
                >
                  {Object.entries(MEAL_TIMING_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 rounded-xl border border-dashed border-border bg-surface/60 p-3.5 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="schedule-custom-time">사용자 지정 시각 (선택)</Label>
                  <Badge variant="outline" className="px-2 py-0.5 text-xs">
                    선택 사항
                  </Badge>
                </div>
                <p id="schedule-custom-time-desc" className="text-xs text-caption break-words">
                  비워 두면 프로필에 설정한 기본 시각과 식전/식후 오프셋이 자동 적용됩니다. 특정 시각으로 지정할 때만 선택하세요.
                </p>
                <Controller
                  control={control}
                  name="customPlannedTime"
                  render={({ field }) => (
                    <TimePicker
                      ref={field.ref}
                      id="schedule-custom-time"
                      labelPrefix="사용자 지정"
                      allowClear
                      ariaInvalid={Boolean(errors.customPlannedTime)}
                      ariaDescribedBy={
                        errors.customPlannedTime
                          ? 'schedule-custom-time-desc schedule-custom-time-error'
                          : 'schedule-custom-time-desc'
                      }
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                {errors.customPlannedTime && (
                  <p id="schedule-custom-time-error" className="text-sm font-medium text-missed-fg">
                    {errors.customPlannedTime.message}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-border-subtle bg-subtle p-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    생활 슬롯 (복수 선택 가능)
                  </span>
                  <span className="text-xs text-caption">
                    {selectedSlotsOrdered.length >= 2
                      ? `${selectedSlotsOrdered.length}개 슬롯 일괄 등록`
                      : '여러 시간대를 함께 선택하면 한 번에 등록됩니다'}
                  </span>
                </div>
                <div
                  id="schedule-time-slots-group"
                  role="group"
                  aria-label="생활 슬롯"
                  aria-describedby={errors.timeSlots ? 'schedule-timeslots-error' : undefined}
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {ALL_TIME_SLOTS.map((slot) => {
                    const checked = selectedTimeSlots.includes(slot);
                    return (
                      <label
                        key={slot}
                        className={
                          checked
                            ? 'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-primary bg-sage px-3 py-2 text-sm font-semibold text-sage-foreground'
                            : 'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-subtle'
                        }
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTimeSlot(slot)}
                          className="h-4 w-4 cursor-pointer accent-primary"
                        />
                        <span>{TIME_SLOT_LABELS[slot]}</span>
                      </label>
                    );
                  })}
                </div>
                {errors.timeSlots && (
                  <p id="schedule-timeslots-error" className="text-sm font-medium text-missed-fg">
                    {errors.timeSlots.message}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="schedule-meal-timing">식전/식후 오프셋</Label>
                <select
                  id="schedule-meal-timing"
                  className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  {...register('mealTiming')}
                >
                  {Object.entries(MEAL_TIMING_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSlotsOrdered.length <= 1 ? (
                (() => {
                  const singleSlot = selectedSlotsOrdered[0];
                  const singleSlotError = singleSlot
                    ? slotCustomTimeErrors?.[singleSlot]?.message
                    : undefined;
                  return (
                    <div className="space-y-2 rounded-xl border border-dashed border-border bg-surface/60 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="schedule-custom-time">사용자 지정 시각 (선택)</Label>
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          선택 사항
                        </Badge>
                      </div>
                      <p id="schedule-custom-time-desc" className="text-xs text-caption break-words">
                        비워 두면 프로필에 설정한 기본 시각과 식전/식후 오프셋이 자동 적용됩니다. 특정 시각으로 지정할 때만 선택하세요.
                      </p>
                      <TimePicker
                        id="schedule-custom-time"
                        labelPrefix="사용자 지정"
                        allowClear
                        ariaInvalid={Boolean(singleSlotError)}
                        ariaDescribedBy={
                          singleSlotError
                            ? 'schedule-custom-time-desc schedule-custom-time-error'
                            : 'schedule-custom-time-desc'
                        }
                        value={singleSlot ? (slotCustomTimes[singleSlot] ?? '') : ''}
                        onChange={(nextValue) => {
                          const targetSlot = singleSlot ?? TimeSlot.MORNING;
                          updateSlotCustomTime(targetSlot, nextValue);
                        }}
                      />
                      {singleSlotError && (
                        <p id="schedule-custom-time-error" className="text-sm font-medium text-missed-fg">
                          {singleSlotError}
                        </p>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-3 rounded-xl border border-dashed border-border bg-surface/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      선택한 슬롯별 사용자 지정 시각
                    </span>
                    <Badge variant="outline" className="px-2 py-0.5 text-xs">
                      선택 사항
                    </Badge>
                  </div>
                  <p id="schedule-custom-time-desc" className="text-xs text-caption break-words">
                    비워 두면 프로필에 설정한 기본 시각과 식전/식후 오프셋이 자동 적용됩니다. 특정 시각으로 지정할 때만 선택하세요.
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedSlotsOrdered.map((slot) => {
                      const slotError = slotCustomTimeErrors?.[slot]?.message;
                      const slotErrorId = `schedule-custom-time-${slot}-error`;
                      return (
                        <div key={slot} className="min-w-0 space-y-1.5">
                          <Label htmlFor={`schedule-custom-time-${slot}`}>
                            {TIME_SLOT_LABELS[slot]} 사용자 지정 시각 (선택)
                          </Label>
                          <TimePicker
                            id={`schedule-custom-time-${slot}`}
                            labelPrefix={TIME_SLOT_LABELS[slot]}
                            allowClear
                            ariaInvalid={Boolean(slotError)}
                            ariaDescribedBy={
                              slotError
                                ? `schedule-custom-time-desc ${slotErrorId}`
                                : 'schedule-custom-time-desc'
                            }
                            value={slotCustomTimes[slot] ?? ''}
                            onChange={(nextValue) => updateSlotCustomTime(slot, nextValue)}
                          />
                          {slotError && (
                            <p id={slotErrorId} className="text-xs font-medium text-missed-fg">
                              {slotError}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}

        {scheduleType === ScheduleType.EXACT_TIME &&
          (isEditMode ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="schedule-exact-time">복용 시각 (HH:mm)</Label>
                <Controller
                  control={control}
                  name="customPlannedTime"
                  render={({ field }) => (
                    <TimePicker
                      ref={field.ref}
                      id="schedule-exact-time"
                      labelPrefix="복용"
                      ariaInvalid={Boolean(errors.customPlannedTime)}
                      ariaDescribedBy={
                        errors.customPlannedTime ? 'schedule-exact-time-error' : undefined
                      }
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                {errors.customPlannedTime && (
                  <p id="schedule-exact-time-error" className="text-sm font-medium text-missed-fg">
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
          ) : (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-subtle p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-caption">
                  최대 {MAX_BATCH_SCHEDULES}건까지 일괄 등록할 수 있습니다 ({exactTimes.length}/
                  {MAX_BATCH_SCHEDULES}건)
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addExactTime}
                  disabled={exactTimes.length >= MAX_BATCH_SCHEDULES}
                  className="min-h-11"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  복용 시각 추가
                </Button>
              </div>

              <div className="space-y-3">
                {exactTimes.map((timeValue, index) => {
                  const rowError =
                    exactErrors?.[index]?.message ??
                    (index === 0 ? exactErrors?.message : undefined);
                  const fieldId =
                    index === 0 ? 'schedule-exact-time' : `schedule-exact-time-${index}`;
                  const labelText =
                    index === 0 ? '복용 시각 (HH:mm)' : `복용 시각 ${index + 1} (HH:mm)`;

                  return (
                    <div key={fieldId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor={fieldId}>{labelText}</Label>
                        {exactTimes.length > 1 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeExactTime(index)}
                            aria-label={`복용 시각 ${index + 1} 삭제`}
                            className="min-h-11"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            삭제
                          </Button>
                        )}
                      </div>
                      <TimePicker
                        id={fieldId}
                        labelPrefix={index === 0 ? '복용' : `복용 ${index + 1}`}
                        ariaInvalid={Boolean(rowError)}
                        ariaDescribedBy={rowError ? `${fieldId}-error` : undefined}
                        value={timeValue}
                        onChange={(nextValue) => updateExactTime(index, nextValue)}
                      />
                      {rowError && (
                        <p id={`${fieldId}-error`} className="text-sm font-medium text-missed-fg">
                          {rowError}
                        </p>
                      )}
                    </div>
                  );
                })}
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
          ))}

        {scheduleType === ScheduleType.INTERVAL_HOURS && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-subtle p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-interval-start">초회 복용 시각 (HH:mm)</Label>
              <Controller
                control={control}
                name="customPlannedTime"
                render={({ field }) => (
                  <TimePicker
                    ref={field.ref}
                    id="schedule-interval-start"
                    labelPrefix="초회 복용"
                    ariaInvalid={Boolean(errors.customPlannedTime)}
                    ariaDescribedBy={
                      errors.customPlannedTime ? 'schedule-interval-start-error' : undefined
                    }
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              {errors.customPlannedTime && (
                <p id="schedule-interval-start-error" className="text-sm font-medium text-missed-fg">
                  {errors.customPlannedTime.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="schedule-interval-hours">복용 간격 (시간)</Label>
              <Input
                id="schedule-interval-hours"
                type="number"
                inputMode="numeric"
                min={1}
                max={24}
                placeholder="예: 8"
                aria-invalid={Boolean(errors.intervalHours)}
                aria-describedby={errors.intervalHours ? 'schedule-interval-hours-error' : undefined}
                {...register('intervalHours')}
              />
              {errors.intervalHours && (
                <p id="schedule-interval-hours-error" className="text-sm font-medium text-missed-fg">
                  {errors.intervalHours.message}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label>복용 요일</Label>
          <div
            id="schedule-days-group"
            role="group"
            aria-label="복용 요일"
            aria-describedby={errors.daysOfWeek ? 'schedule-days-error' : undefined}
            className="flex flex-wrap gap-1.5"
          >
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
            <p id="schedule-days-error" className="text-sm font-medium text-missed-fg">
              {errors.daysOfWeek.message}
            </p>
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
                  ref={field.ref}
                  id="schedule-start-date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ariaInvalid={Boolean(errors.startDate)}
                  ariaDescribedBy={errors.startDate ? 'schedule-start-date-error' : undefined}
                  presets={startDatePresets}
                />
              )}
            />
            {errors.startDate && (
              <p id="schedule-start-date-error" className="text-sm font-medium text-missed-fg">
                {errors.startDate.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="schedule-end-date">종료일 (선택)</Label>
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => (
                <DatePicker
                  ref={field.ref}
                  id="schedule-end-date"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  allowClear
                  placeholder="종료일 없음"
                  ariaInvalid={Boolean(errors.endDate)}
                  ariaDescribedBy={errors.endDate ? 'schedule-end-date-error' : undefined}
                  presets={endDatePresets}
                />
              )}
            />
            {errors.endDate && (
              <p id="schedule-end-date-error" className="text-sm font-medium text-missed-fg">
                {errors.endDate.message}
              </p>
            )}
          </div>
        </div>

        <label
          htmlFor="schedule-alarm-enabled"
          className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border-subtle bg-subtle px-4 py-2.5"
        >
          <span className="text-sm font-semibold text-foreground">복약 알림 활성화</span>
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
            {isSubmitting
              ? '저장 중...'
              : editingSchedule
                ? '스케줄 수정'
                : batchScheduleCount >= 2
                  ? `스케줄 ${batchScheduleCount}건 일괄 등록`
                  : '스케줄 등록'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
