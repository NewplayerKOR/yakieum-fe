import {
  EXTENDED_API_TIMEOUT_MS,
  OCR_API_TIMEOUT_MS,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
} from '@/lib/api-client';
import type { DrugWarning } from '@/services/drug.service';
import {
  AdministrationRoute,
  DosageUnit,
  type DrugWarningType,
  type TimeSlot,
  type WarningSeverity,
} from '@/types/enums';

export const MAX_DUR_CHECK_ITEMS = 20;
export const MAX_GROUP_NAME_LENGTH = 50;
export const MAX_OCR_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_OCR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const SUGGESTED_MEDICATION_GROUPS = [
  '고혈압약',
  '당뇨약',
  '감기약',
  '비염약',
  '영양제',
  '외용제(연고·크림)',
] as const;

export interface MedicationDrugSummary {
  drugCacheId: number;
  itemSeq: string;
  itemName: string;
  etcOtcName: string | null;
  itemImageUrl: string | null;
}

export interface Medication {
  medicationId: number;
  profileId: number;
  drugInfo: MedicationDrugSummary | null;
  displayName: string;
  groupName: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  administrationRoute?: AdministrationRoute | null;
  totalQuantity: number | null;
  remainingQuantity: number | null;
  lowStockWarning: boolean;
  instructionsMemo: string | null;
  active: boolean;
  warnings: DrugWarning[];
  prn?: boolean;
  minIntervalHours?: number | null;
  maxDailyDoses?: number | null;
  estimatedDailyConsumption?: number | null;
  daysRemaining?: number | null;
  estimatedDepletionDate?: string | null;
}

export interface CreateMedicationRequest {
  itemSeq?: string | null;
  displayName: string;
  groupName?: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  administrationRoute?: AdministrationRoute | null;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
  prn?: boolean;
  minIntervalHours?: number | null;
  maxDailyDoses?: number | null;
}

export interface UpdateMedicationRequest {
  displayName?: string;
  groupName?: string | null;
  dosageAmount?: number;
  dosageUnit?: DosageUnit;
  administrationRoute?: AdministrationRoute | null;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
  active?: boolean;
  prn?: boolean;
  minIntervalHours?: number | null;
  maxDailyDoses?: number | null;
}

export interface CreateMedicationRefillRequest {
  addedQuantity: number;
  updateTotalQuantity?: boolean;
  memo?: string | null;
}

export interface MedicationRefillLog {
  refillLogId: number;
  medicationId: number;
  addedQuantity: number;
  previousRemaining: number | null;
  newRemaining: number;
  daysRemaining: number | null;
  estimatedDepletionDate: string | null;
  recordedByUserName: string | null;
  memo: string | null;
  refilledAt: string;
}

export interface PrescriptionOcrMatchedDrug {
  itemSeq: string;
  itemName: string;
  entpName: string | null;
  etcOtcName: string | null;
}

export interface PrescriptionOcrDraftItem {
  rawMedicationName: string;
  dosageAmount: number | null;
  dosageUnit: DosageUnit | null;
  dailyDoseCount: number | null;
  durationDays: number | null;
  suggestedTimeSlots: TimeSlot[];
  confidence: number;
  matchedDrug: PrescriptionOcrMatchedDrug | null;
}

export interface PrescriptionOcrDraftResponse {
  provider: string;
  items: PrescriptionOcrDraftItem[];
  durCheck: DurCheckResponse | null;
}

export interface DurCheckRequest {
  itemSeqs: string[];
  includeActiveMedications?: boolean;
}

export interface DurConflictItem {
  type: DrugWarningType | string;
  severity: WarningSeverity;
  sourceItemSeq: string;
  sourceItemName: string;
  targetMedicationId: number | null;
  targetItemSeq: string;
  targetItemName: string;
  existingMedication: boolean;
  message: string;
}

export interface DurCheckDrugItem {
  itemSeq: string;
  itemName: string;
  etcOtcName: string | null;
  warnings: DrugWarning[];
}

export interface DurCheckResponse {
  profileId: number;
  checkedCount: number;
  activeMedicationCount: number;
  hasDangerWarning: boolean;
  hasWarning: boolean;
  consultationNotice: string;
  conflicts: DurConflictItem[];
  items: DurCheckDrugItem[];
}

export const DOSAGE_UNIT_LABELS: Record<DosageUnit, string> = {
  TABLET: '정',
  CAPSULE: '캡슐',
  PACKET: '포',
  ML: 'mL',
  DROP: '방울',
  PUFF: '회 분사',
  PATCH: '매(패치)',
  APPLY: '회 도포',
  GRAM: 'g',
  OTHER: '기타',
};

const EXTERNAL_DOSAGE_UNITS: ReadonlySet<DosageUnit> = new Set([
  DosageUnit.PATCH,
  DosageUnit.PUFF,
  DosageUnit.DROP,
  DosageUnit.APPLY,
  DosageUnit.GRAM,
]);

const EXTERNAL_MEDICATION_KEYWORDS = [
  '연고',
  '크림',
  '겔',
  '로션',
  '안연고',
  '점안',
  '스프레이',
  '패치',
  '흡입',
  '외용',
] as const;

/** OCR 추출 약물명에서 `_`, `/`, `\` 등 특수 구분자를 공백으로 치환하고 연속 공백을 축소한다 */
export function sanitizeOcrMedicationName(rawName: string): string {
  return rawName
    .replace(/[_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ExternalMedicationCandidate {
  administrationRoute?: AdministrationRoute | null;
  dosageUnit?: DosageUnit | null;
  displayName?: string | null;
  itemName?: string | null;
  chart?: string | null;
  groupName?: string | null;
}

/** 투여경로·단위·약물명/성상 키워드 기준으로 비경구 외용제(연고·크림·점안·패치·흡입 등) 여부를 판별한다 */
export function isExternalMedication(target: ExternalMedicationCandidate | null | undefined): boolean {
  if (!target) {
    return false;
  }
  if (
    target.administrationRoute &&
    target.administrationRoute !== AdministrationRoute.ORAL &&
    target.administrationRoute !== AdministrationRoute.OTHER
  ) {
    return true;
  }
  if (target.dosageUnit && EXTERNAL_DOSAGE_UNITS.has(target.dosageUnit)) {
    return true;
  }
  const combinedText = [target.displayName, target.itemName, target.chart, target.groupName]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(' ');
  if (!combinedText) {
    return false;
  }
  return EXTERNAL_MEDICATION_KEYWORDS.some((keyword) => combinedText.includes(keyword));
}

/** 공백·중복 품목코드를 제거하고 최대 20건 제한을 검증한다 */
export function normalizeDurCheckItemSeqs(itemSeqs: string[]): string[] {
  const unique = Array.from(
    new Set(itemSeqs.map((seq) => seq.trim()).filter((seq) => seq.length > 0)),
  );
  if (unique.length === 0) {
    throw new Error('DUR 사전 점검을 실행할 의약품을 1개 이상 선택해 주세요.');
  }
  if (unique.length > MAX_DUR_CHECK_ITEMS) {
    throw new Error(`DUR 사전 점검은 한 번에 최대 ${MAX_DUR_CHECK_ITEMS}개 품목까지만 요청할 수 있습니다.`);
  }
  return unique;
}

export function getMedications(
  profileId: number,
  activeOnly = true,
  groupName?: string,
): Promise<Medication[]> {
  return apiGet<Medication[]>(`/v1/profiles/${profileId}/medications`, {
    params: groupName !== undefined ? { activeOnly, groupName } : { activeOnly },
  });
}

export function getMedicationGroups(profileId: number, activeOnly = true): Promise<string[]> {
  return apiGet<string[]>(`/v1/profiles/${profileId}/medications/groups`, {
    params: { activeOnly },
  });
}

export function getMedication(profileId: number, medicationId: number): Promise<Medication> {
  return apiGet<Medication>(`/v1/profiles/${profileId}/medications/${medicationId}`);
}

export function createMedication(
  profileId: number,
  payload: CreateMedicationRequest,
): Promise<Medication> {
  return apiPost<Medication, CreateMedicationRequest>(
    `/v1/profiles/${profileId}/medications`,
    payload,
    { timeout: EXTENDED_API_TIMEOUT_MS },
  );
}

export function updateMedication(
  profileId: number,
  medicationId: number,
  payload: UpdateMedicationRequest,
): Promise<Medication> {
  return apiPatch<Medication, UpdateMedicationRequest>(
    `/v1/profiles/${profileId}/medications/${medicationId}`,
    payload,
  );
}

export function deleteMedication(profileId: number, medicationId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}/medications/${medicationId}`);
}

export function checkMedicationsDur(
  profileId: number,
  payload: DurCheckRequest,
): Promise<DurCheckResponse> {
  const itemSeqs = normalizeDurCheckItemSeqs(payload.itemSeqs);
  return apiPost<DurCheckResponse, DurCheckRequest>(
    `/v1/profiles/${profileId}/medications/dur-check`,
    {
      itemSeqs,
      includeActiveMedications: payload.includeActiveMedications ?? true,
    },
    { timeout: EXTENDED_API_TIMEOUT_MS },
  );
}

export function refillMedication(
  profileId: number,
  medicationId: number,
  payload: CreateMedicationRefillRequest,
): Promise<MedicationRefillLog> {
  return apiPost<MedicationRefillLog, CreateMedicationRefillRequest>(
    `/v1/profiles/${profileId}/medications/${medicationId}/refill`,
    {
      addedQuantity: payload.addedQuantity,
      updateTotalQuantity: payload.updateTotalQuantity ?? true,
      memo: payload.memo ?? null,
    },
  );
}

export function getMedicationRefills(
  profileId: number,
  medicationId: number,
): Promise<MedicationRefillLog[]> {
  return apiGet<MedicationRefillLog[]>(
    `/v1/profiles/${profileId}/medications/${medicationId}/refills`,
  );
}

/** 처방전·약봉투 OCR 업로드 이미지의 MIME 형식과 크기(최대 10MB)를 사전 검증한다 */
export function validateOcrImageFile(file: File): string | null {
  if (!file || file.size <= 0) {
    return '분석할 처방전 또는 약봉투 이미지 파일을 선택해 주세요.';
  }
  const normalizedType = file.type.toLowerCase();
  if (!ALLOWED_OCR_MIME_TYPES.includes(normalizedType as (typeof ALLOWED_OCR_MIME_TYPES)[number])) {
    return 'JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.';
  }
  if (file.size > MAX_OCR_FILE_SIZE_BYTES) {
    return '이미지 파일 크기는 최대 10MB까지 업로드할 수 있습니다.';
  }
  return null;
}

export function createPrescriptionOcrDraft(
  profileId: number,
  file: File,
): Promise<PrescriptionOcrDraftResponse> {
  const validationError = validateOcrImageFile(file);
  if (validationError) {
    return Promise.reject(new Error(validationError));
  }
  const formData = new FormData();
  formData.append('file', file);
  return apiPost<PrescriptionOcrDraftResponse, FormData>(
    `/v1/profiles/${profileId}/medications/ocr-draft`,
    formData,
    {
      timeout: OCR_API_TIMEOUT_MS,
      headers: {
        // apiClient 기본 application/json 헤더를 제거해 브라우저가 multipart boundary를 자동 지정하게 한다
        'Content-Type': undefined,
      },
    },
  );
}
