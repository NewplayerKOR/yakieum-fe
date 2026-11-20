import { apiGet } from '@/lib/api-client';
import type { DrugWarning } from '@/services/drug.service';
import type { SymptomSeverity } from '@/services/symptom.service';
import type { DosageUnit, Gender, RelationshipType, WarningSeverity } from '@/types/enums';

export const MEDICAL_REPORT_DAY_OPTIONS = [7, 30, 90, 180, 365] as const;

export interface MedicalSummaryPatientInfo {
  profileId: number;
  name: string;
  relationship: RelationshipType;
  birthDate: string | null;
  age: number | null;
  gender: Gender | null;
  pregnantOrNursing: boolean;
  allergyMemo: string | null;
}

export interface MedicalSummaryMedicationItem {
  medicationId: number;
  displayName: string;
  groupName: string | null;
  mainIngredient: string | null;
  dosageAmount: number;
  dosageUnit: DosageUnit;
  prn: boolean;
  remainingQuantity: number | null;
  daysRemaining: number | null;
  scheduleSummaries: string[];
  warnings: DrugWarning[];
}

export interface MedicalSummaryDurWarning {
  severity: WarningSeverity;
  warningType: string;
  message: string;
  relatedMedicationNames: string[];
}

export interface MedicalSummaryAdherence {
  totalCount: number;
  takenCount: number;
  missedCount: number;
  skippedCount: number;
  adherenceRate: number;
}

export interface MedicalSummaryPrnByMedication {
  medicationId: number;
  displayName: string;
  doseCount: number;
  safetyOverrideCount: number;
  lastTakenAt: string | null;
}

export interface MedicalSummaryPrn {
  totalPrnCount: number;
  byMedication: MedicalSummaryPrnByMedication[];
}

export interface MedicalSummarySymptomItem {
  symptomLogId: number;
  occurredAt: string;
  severity: SymptomSeverity;
  symptoms: string[];
  medicationName: string | null;
  memo: string | null;
}

export interface MedicalSummaryReport {
  generatedAt: string;
  periodStartDate: string;
  periodEndDate: string;
  days: number;
  patientInfo: MedicalSummaryPatientInfo;
  activeMedications: MedicalSummaryMedicationItem[];
  durWarnings: MedicalSummaryDurWarning[];
  consultationNotice: string | null;
  adherenceSummary: MedicalSummaryAdherence;
  recentPrnSummary: MedicalSummaryPrn;
  recentSymptoms: MedicalSummarySymptomItem[];
}

export function getMedicalSummaryReport(
  profileId: number,
  days = 30,
): Promise<MedicalSummaryReport> {
  return apiGet<MedicalSummaryReport>(`/v1/profiles/${profileId}/reports/medical-summary`, {
    params: { days },
  });
}
