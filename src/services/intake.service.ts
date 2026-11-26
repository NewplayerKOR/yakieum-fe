import { apiClient, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type {
  AdministrationRoute,
  DosageUnit,
  IntakeStatus,
  MealTiming,
  TimeSlot,
} from '@/types/enums';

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
  administrationRoute?: AdministrationRoute | null;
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
  const trimmed = isoString.trim();
  const shortTimeMatch = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(trimmed);
  if (shortTimeMatch) {
    return `${shortTimeMatch[1]}:${shortTimeMatch[2]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const timeMatch = trimmed.match(/T(\d{2}:\d{2})/);
    return timeMatch ? timeMatch[1] : trimmed;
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

export interface CreatePrnIntakeRequest {
  medicationId: number;
  dosageAmount?: number | null;
  takenAt?: string | null;
  note?: string | null;
  force?: boolean;
}

export interface PrnIntakeLogItem {
  prnLogId: number;
  profileId: number;
  medicationId: number;
  medicationName: string;
  medicationGroupName: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  administrationRoute?: AdministrationRoute | null;
  takenAt: string;
  checkedByUserName: string | null;
  note: string | null;
  safetyOverride: boolean;
  remainingQuantity: number | null;
}

export function createPrnIntakeLog(
  profileId: number,
  payload: CreatePrnIntakeRequest,
): Promise<PrnIntakeLogItem> {
  return apiPost<PrnIntakeLogItem, CreatePrnIntakeRequest>(
    `/v1/profiles/${profileId}/intake-logs/prn`,
    {
      ...payload,
      force: payload.force ?? false,
    },
  );
}

export function getPrnIntakeLogs(
  profileId: number,
  params?: { startDate?: string; endDate?: string },
): Promise<PrnIntakeLogItem[]> {
  return apiGet<PrnIntakeLogItem[]>(`/v1/profiles/${profileId}/intake-logs/prn`, {
    params: {
      ...(params?.startDate ? { startDate: params.startDate } : {}),
      ...(params?.endDate ? { endDate: params.endDate } : {}),
    },
  });
}

export function deletePrnIntakeLog(profileId: number, prnLogId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}/intake-logs/prn/${prnLogId}`);
}

export type IntakeExportFormat = 'csv' | 'json';

export const MAX_EXPORT_RANGE_DAYS = 366;

export interface ExportIntakeLogsParams {
  startDate: string;
  endDate: string;
  format?: IntakeExportFormat;
  includePrn?: boolean;
  bom?: boolean;
}

export interface ExportIntakeLogsResult {
  blob: Blob;
  filename: string;
  contentType: string;
}

/** 백업 조회 기간의 유효성(시작 <= 종료, 최대 366일)을 검증한다 */
export function validateExportDateRange(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) {
    return '시작일과 종료일을 모두 선택해 주세요.';
  }
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endDate);
  if (!startMatch || !endMatch) {
    return '날짜 형식이 올바르지 않습니다(YYYY-MM-DD).';
  }
  const startUtc = Date.UTC(Number(startMatch[1]), Number(startMatch[2]) - 1, Number(startMatch[3]));
  const endUtc = Date.UTC(Number(endMatch[1]), Number(endMatch[2]) - 1, Number(endMatch[3]));
  if (startUtc > endUtc) {
    return '종료일은 시작일보다 같거나 이후여야 합니다.';
  }
  const inclusiveDays = Math.floor((endUtc - startUtc) / (24 * 60 * 60 * 1000)) + 1;
  if (inclusiveDays > MAX_EXPORT_RANGE_DAYS) {
    return `백업 내보내기 기간은 최대 ${MAX_EXPORT_RANGE_DAYS}일까지 선택할 수 있습니다.`;
  }
  return null;
}

/** Content-Disposition 헤더에서 다운로드 파일명을 안전하게 추출한다 */
export function parseContentDispositionFilename(
  headerValue: string | undefined | null,
  fallbackFilename: string,
): string {
  if (!headerValue) {
    return fallbackFilename;
  }
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim());
      if (decoded) {
        return decoded;
      }
    } catch {
      // 잘못된 퍼센트 인코딩은 일반 filename 파싱으로 폴백
    }
  }
  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(headerValue);
  if (quotedMatch?.[1]?.trim()) {
    return quotedMatch[1].trim();
  }
  const plainMatch = /filename\s*=\s*([^;]+)/i.exec(headerValue);
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim();
  }
  return fallbackFilename;
}

export async function exportIntakeLogs(
  profileId: number,
  params: ExportIntakeLogsParams,
): Promise<ExportIntakeLogsResult> {
  const validationError = validateExportDateRange(params.startDate, params.endDate);
  if (validationError) {
    throw new Error(validationError);
  }
  const format: IntakeExportFormat = params.format ?? 'csv';
  const fallbackFilename = `yakieum-intake-${profileId}-${params.startDate}_${params.endDate}.${format}`;

  const response = await apiClient.get<Blob>(`/v1/profiles/${profileId}/intake-logs/export`, {
    params: {
      startDate: params.startDate,
      endDate: params.endDate,
      format,
      includePrn: params.includePrn ?? true,
      bom: params.bom ?? true,
    },
    responseType: 'blob',
  });

  const headers = response.headers as Record<string, string | undefined>;
  const contentDisposition = headers['content-disposition'] ?? headers['Content-Disposition'];
  const contentType =
    headers['content-type'] ??
    headers['Content-Type'] ??
    (format === 'csv' ? 'text/csv; charset=UTF-8' : 'application/json; charset=UTF-8');

  return {
    blob: response.data,
    filename: parseContentDispositionFilename(contentDisposition, fallbackFilename),
    contentType,
  };
}
