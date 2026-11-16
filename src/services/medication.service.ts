import { EXTENDED_API_TIMEOUT_MS, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { DrugWarning } from '@/services/drug.service';
import type { DosageUnit, DrugWarningType, WarningSeverity } from '@/types/enums';

export const MAX_DUR_CHECK_ITEMS = 20;
export const MAX_GROUP_NAME_LENGTH = 50;
export const SUGGESTED_MEDICATION_GROUPS = [
  '고혈압약',
  '당뇨약',
  '감기약',
  '비염약',
  '영양제',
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
  totalQuantity: number | null;
  remainingQuantity: number | null;
  lowStockWarning: boolean;
  instructionsMemo: string | null;
  active: boolean;
  warnings: DrugWarning[];
}

export interface CreateMedicationRequest {
  itemSeq?: string | null;
  displayName: string;
  groupName?: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
}

export interface UpdateMedicationRequest {
  displayName?: string;
  groupName?: string | null;
  dosageAmount?: number;
  dosageUnit?: DosageUnit;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
  active?: boolean;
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
  OTHER: '기타',
};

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
