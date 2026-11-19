import { apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { DosageUnit, IntakeStatus, MealTiming, TimeSlot } from '@/types/enums';

export interface IntakeSummary {
  totalCount: number;
  takenCount: number;
  pendingCount: number;
  snoozedCount: number;
  skippedCount: number;
  missedCount: number;
}

export interface IntakeLogItem {
  logId: number;
  scheduleId: number;
  medicationId: number;
  medicationDisplayName: string;
  medicationGroupName: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  timeSlot: TimeSlot | null;
  mealTiming: MealTiming | null;
  scheduledDateTime: string;
  status: IntakeStatus;
  actualTakenAt: string | null;
  checkedByUserName: string | null;
  snoozeCount: number;
  nextSnoozeAt: string | null;
  note: string | null;
}

export interface IntakeChecklistResponse {
  profileId: number;
  profileName: string;
  date: string;
  summary: IntakeSummary;
  logs: IntakeLogItem[];
}

export interface UpdateIntakeStatusRequest {
  status: 'TAKEN' | 'SKIPPED' | 'PENDING';
  actualTakenAt?: string | null;
  note?: string | null;
}

export interface UpdateIntakeStatusResponse {
  logId: number;
  previousStatus: IntakeStatus;
  currentStatus: IntakeStatus;
  actualTakenAt: string | null;
  checkedByUserId: number;
  checkedByUserName: string;
  medicationRemainingQuantity: number | null;
  lowStockWarning: boolean;
}

export const MAX_BATCH_INTAKE_LOG_IDS = 30;

export interface BatchUpdateIntakeStatusRequest {
  logIds: number[];
  status: 'TAKEN' | 'SKIPPED' | 'PENDING';
  actualTakenAt?: string | null;
  note?: string | null;
}

export interface BatchUpdateIntakeStatusItem {
  logId: number;
  previousStatus: IntakeStatus;
  currentStatus: IntakeStatus;
  alreadyUpdated: boolean;
  medicationRemainingQuantity: number | null;
  lowStockWarning: boolean;
}

export interface BatchUpdateIntakeStatusResponse {
  targetStatus: IntakeStatus;
  updatedCount: number;
  skippedCount: number;
  items: BatchUpdateIntakeStatusItem[];
}

/** 일괄 복약 상태 변경 대상 logIds를 입력 순서를 유지해 중복 제거하고 1~30건 범위를 검증한다 */
export function normalizeBatchLogIds(logIds: readonly number[]): number[] {
  const seen = new Set<number>();
  const normalized: number[] = [];
  for (const id of logIds) {
    if (Number.isInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      normalized.push(id);
    }
  }
  if (normalized.length === 0) {
    throw new Error('일괄 처리할 복약 기록을 1건 이상 선택해 주세요.');
  }
  if (normalized.length > MAX_BATCH_INTAKE_LOG_IDS) {
    throw new Error(`일괄 복약 상태 변경은 한 번에 최대 ${MAX_BATCH_INTAKE_LOG_IDS}건까지 가능합니다.`);
  }
  return normalized;
}

export interface SnoozeIntakeRequest {
  snoozeMinutes: 10 | 30;
}

export interface SnoozeIntakeResponse {
  logId: number;
  status: IntakeStatus;
  snoozeCount: number;
  maxSnoozeCount: number;
  nextSnoozeAt: string;
}

export const INTAKE_STATUS_META: Record<
  IntakeStatus,
  { label: string; badgeVariant: 'taken' | 'pending' | 'snoozed' | 'missed' | 'skipped' }
> = {
  TAKEN: { label: '복용 완료', badgeVariant: 'taken' },
  PENDING: { label: '복용 대기', badgeVariant: 'pending' },
  SNOOZED: { label: '다시 알림', badgeVariant: 'snoozed' },
  MISSED: { label: '미복용', badgeVariant: 'missed' },
  SKIPPED: { label: '건너뜀', badgeVariant: 'skipped' },
};

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatIsoTime(isoString: string | null): string {
  if (!isoString) return '';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    const timeMatch = isoString.match(/T(\d{2}:\d{2})/);
    return timeMatch ? timeMatch[1] : isoString;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
}

export function getIntakeLogs(
  profileId: number,
  date?: string,
): Promise<IntakeChecklistResponse> {
  return apiGet<IntakeChecklistResponse>(`/v1/profiles/${profileId}/intake-logs`, {
    params: date ? { date } : undefined,
  });
}

export function updateIntakeStatus(
  profileId: number,
  logId: number,
  payload: UpdateIntakeStatusRequest,
): Promise<UpdateIntakeStatusResponse> {
  return apiPatch<UpdateIntakeStatusResponse, UpdateIntakeStatusRequest>(
    `/v1/profiles/${profileId}/intake-logs/${logId}/status`,
    payload,
  );
}

export function batchUpdateIntakeStatus(
  profileId: number,
  payload: BatchUpdateIntakeStatusRequest,
): Promise<BatchUpdateIntakeStatusResponse> {
  const normalizedLogIds = normalizeBatchLogIds(payload.logIds);
  return apiPatch<BatchUpdateIntakeStatusResponse, BatchUpdateIntakeStatusRequest>(
    `/v1/profiles/${profileId}/intake-logs/batch-status`,
    {
      ...payload,
      logIds: normalizedLogIds,
    },
  );
}

export function snoozeIntake(
  profileId: number,
  logId: number,
  payload: SnoozeIntakeRequest,
): Promise<SnoozeIntakeResponse> {
  return apiPost<SnoozeIntakeResponse, SnoozeIntakeRequest>(
    `/v1/profiles/${profileId}/intake-logs/${logId}/snooze`,
    payload,
  );
}
