import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type {
  AdministrationRoute,
  MealTiming,
  ScheduleType,
  TimeSlot,
} from '@/types/enums';

export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export const ALL_DAYS_OF_WEEK: DayOfWeek[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export const DAY_OF_WEEK_LABELS: Record<DayOfWeek, string> = {
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
  SUN: '일',
};

export const SCHEDULE_TYPE_LABELS: Record<ScheduleType, string> = {
  TIME_SLOT: '생활 슬롯',
  EXACT_TIME: '절대 시각',
  INTERVAL_HOURS: '시간 간격',
};

export const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  MORNING: '아침',
  LUNCH: '점심',
  DINNER: '저녁',
  BEDTIME: '취침 전',
};

export const MEAL_TIMING_LABELS: Record<MealTiming, string> = {
  BEFORE_MEAL: '식전 (-30분)',
  AFTER_MEAL: '식후 (+30분)',
  WITH_MEAL: '식사와 함께',
  EMPTY_STOMACH: '공복',
  ANYTIME: '식사 무관',
};

export interface IntakeSchedule {
  scheduleId: number;
  profileId: number;
  medicationId: number;
  medicationDisplayName: string;
  medicationGroupName: string | null;
  administrationRoute?: AdministrationRoute | null;
  scheduleType: ScheduleType;
  timeSlot: TimeSlot | null;
  mealTiming: MealTiming | null;
  plannedTime: string;
  intervalHours: number | null;
  daysOfWeek: DayOfWeek[];
  startDate: string;
  endDate: string | null;
  alarmEnabled: boolean;
  active: boolean;
}

export const MAX_BATCH_SCHEDULES = 30;

export interface CreateScheduleRequest {
  medicationId: number;
  scheduleType: ScheduleType;
  timeSlot?: TimeSlot | null;
  mealTiming?: MealTiming | null;
  customPlannedTime?: string | null;
  intervalHours?: number | null;
  daysOfWeek: DayOfWeek[];
  startDate: string;
  endDate?: string | null;
  alarmEnabled: boolean;
}

export interface BatchCreateSchedulesRequest {
  schedules: CreateScheduleRequest[];
}

export interface BatchCreateSchedulesResponse {
  createdCount: number;
  schedules: IntakeSchedule[];
}

export type UpdateScheduleRequest = Partial<Omit<CreateScheduleRequest, 'medicationId'>> & {
  active?: boolean;
};

export function getSchedules(
  profileId: number,
  params?: { activeOnly?: boolean; medicationId?: number },
): Promise<IntakeSchedule[]> {
  return apiGet<IntakeSchedule[]>(`/v1/profiles/${profileId}/schedules`, {
    params: {
      activeOnly: params?.activeOnly ?? true,
      ...(params?.medicationId ? { medicationId: params.medicationId } : {}),
    },
  });
}

export function createSchedule(
  profileId: number,
  payload: CreateScheduleRequest,
): Promise<IntakeSchedule> {
  return apiPost<IntakeSchedule, CreateScheduleRequest>(
    `/v1/profiles/${profileId}/schedules`,
    payload,
  );
}

export function createSchedulesBatch(
  profileId: number,
  payload: BatchCreateSchedulesRequest,
): Promise<BatchCreateSchedulesResponse> {
  if (payload.schedules.length < 1 || payload.schedules.length > MAX_BATCH_SCHEDULES) {
    return Promise.reject(
      new Error(`일괄 스케줄 등록은 1건 이상 최대 ${MAX_BATCH_SCHEDULES}건까지 요청할 수 있습니다.`),
    );
  }
  return apiPost<BatchCreateSchedulesResponse, BatchCreateSchedulesRequest>(
    `/v1/profiles/${profileId}/schedules/batch`,
    payload,
  );
}

export function updateSchedule(
  profileId: number,
  scheduleId: number,
  payload: UpdateScheduleRequest,
): Promise<IntakeSchedule> {
  return apiPatch<IntakeSchedule, UpdateScheduleRequest>(
    `/v1/profiles/${profileId}/schedules/${scheduleId}`,
    payload,
  );
}

export function deleteSchedule(profileId: number, scheduleId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}/schedules/${scheduleId}`);
}
