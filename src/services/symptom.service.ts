import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { PageResponse } from '@/types/api';

export const SymptomSeverity = {
  MILD: 'MILD',
  MODERATE: 'MODERATE',
  SEVERE: 'SEVERE',
} as const;

export type SymptomSeverity = (typeof SymptomSeverity)[keyof typeof SymptomSeverity];

export const MAX_SYMPTOM_TAGS = 10;

export const SUGGESTED_SYMPTOM_TAGS = [
  '속쓰림',
  '졸림',
  '어지러움',
  '두통',
  '메스꺼움',
  '발진·가려움',
  '소화불량',
  '입마름',
] as const;

export const SYMPTOM_SEVERITY_META: Record<
  SymptomSeverity,
  { label: string; description: string; badgeVariant: 'info' | 'warning' | 'danger' }
> = {
  MILD: {
    label: '경미 (MILD)',
    description: '일상생활에 큰 지장이 없는 가벼운 증상',
    badgeVariant: 'info',
  },
  MODERATE: {
    label: '보통 (MODERATE)',
    description: '불편감이 지속되어 의사·약사 상담이 권장되는 증상',
    badgeVariant: 'warning',
  },
  SEVERE: {
    label: '심함 (SEVERE)',
    description: '즉시 복용 중단 검토 및 의료진 진료가 필요한 심한 증상',
    badgeVariant: 'danger',
  },
};

export interface SymptomLogItem {
  symptomLogId: number;
  profileId: number;
  medicationId: number | null;
  medicationName: string | null;
  intakeLogId: number | null;
  occurredAt: string;
  severity: SymptomSeverity;
  symptoms: string[];
  memo: string | null;
  recordedByUserName: string | null;
  createdAt: string;
}

export interface CreateSymptomLogRequest {
  medicationId?: number | null;
  intakeLogId?: number | null;
  occurredAt: string;
  severity: SymptomSeverity;
  symptoms: string[];
  memo?: string | null;
}

export interface UpdateSymptomLogRequest {
  medicationId?: number | null;
  intakeLogId?: number | null;
  occurredAt?: string;
  severity?: SymptomSeverity;
  symptoms?: string[];
  memo?: string | null;
}

export interface GetSymptomLogsParams {
  startDate?: string;
  endDate?: string;
  medicationId?: number;
  page?: number;
  size?: number;
}

export function getSymptomLogs(
  profileId: number,
  params?: GetSymptomLogsParams,
): Promise<PageResponse<SymptomLogItem>> {
  return apiGet<PageResponse<SymptomLogItem>>(`/v1/profiles/${profileId}/symptoms`, {
    params: {
      ...(params?.startDate ? { startDate: params.startDate } : {}),
      ...(params?.endDate ? { endDate: params.endDate } : {}),
      ...(params?.medicationId ? { medicationId: params.medicationId } : {}),
      page: params?.page ?? 0,
      size: params?.size ?? 10,
    },
  });
}

export function createSymptomLog(
  profileId: number,
  payload: CreateSymptomLogRequest,
): Promise<SymptomLogItem> {
  return apiPost<SymptomLogItem, CreateSymptomLogRequest>(
    `/v1/profiles/${profileId}/symptoms`,
    payload,
  );
}

export function updateSymptomLog(
  profileId: number,
  symptomLogId: number,
  payload: UpdateSymptomLogRequest,
): Promise<SymptomLogItem> {
  return apiPatch<SymptomLogItem, UpdateSymptomLogRequest>(
    `/v1/profiles/${profileId}/symptoms/${symptomLogId}`,
    payload,
  );
}

export function deleteSymptomLog(profileId: number, symptomLogId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}/symptoms/${symptomLogId}`);
}
