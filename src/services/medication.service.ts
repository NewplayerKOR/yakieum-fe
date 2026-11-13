import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { DrugWarning } from '@/services/drug.service';
import type { DosageUnit } from '@/types/enums';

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
  dosageAmount: number;
  dosageUnit: DosageUnit;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
}

export interface UpdateMedicationRequest {
  displayName?: string;
  dosageAmount?: number;
  dosageUnit?: DosageUnit;
  totalQuantity?: number | null;
  remainingQuantity?: number | null;
  instructionsMemo?: string | null;
  active?: boolean;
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

export function getMedications(profileId: number, activeOnly = true): Promise<Medication[]> {
  return apiGet<Medication[]>(`/v1/profiles/${profileId}/medications`, {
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
