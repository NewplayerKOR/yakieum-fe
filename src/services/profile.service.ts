import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { Gender, ProfileRole, RelationshipType } from '@/types/enums';

export type AgeGroupWarningTarget = 'CHILD' | 'SENIOR' | 'ADULT' | 'UNKNOWN';

export interface ProfileSummary {
  profileId: number;
  name: string;
  relationship: RelationshipType;
  birthDate: string | null;
  ageGroupWarningTarget: AgeGroupWarningTarget;
  pregnantOrNursing: boolean;
  myRole: ProfileRole;
  isShared: boolean;
  ownerName?: string | null;
  activeMedicationCount: number;
}

export interface ProfileDetail {
  profileId: number;
  ownerUserId: number;
  name: string;
  relationship: RelationshipType;
  birthDate: string | null;
  age: number | null;
  ageGroupWarningTarget: AgeGroupWarningTarget;
  gender: Gender | null;
  pregnantOrNursing: boolean;
  allergyMemo: string | null;
  morningSlotTime: string;
  lunchSlotTime: string;
  dinnerSlotTime: string;
  bedtimeSlotTime: string;
  missedThresholdMinutes: number;
  myRole: ProfileRole;
}

export interface CreateProfileRequest {
  name: string;
  relationship: RelationshipType;
  birthDate?: string;
  gender?: Gender;
  pregnantOrNursing?: boolean;
  allergyMemo?: string;
  morningSlotTime?: string;
  lunchSlotTime?: string;
  dinnerSlotTime?: string;
  bedtimeSlotTime?: string;
  missedThresholdMinutes?: number;
}

export type UpdateProfileRequest = Partial<CreateProfileRequest>;

export const RELATIONSHIP_LABELS: Record<RelationshipType, string> = {
  SELF: '본인',
  PARENT: '부모',
  CHILD: '자녀',
  SPOUSE: '배우자',
  PATIENT: '환자',
  OTHER: '기타',
};

export const AGE_GROUP_LABELS: Record<AgeGroupWarningTarget, string> = {
  CHILD: '소아(만 12세 미만)',
  SENIOR: '고령자(만 65세 이상)',
  ADULT: '성인',
  UNKNOWN: '연령 미상',
};

/** 백엔드 "HH:mm:ss" 문자열을 input[type="time"]용 "HH:mm"으로 변환 */
export function formatTimeForInput(value?: string | null, fallback = '08:00'): string {
  if (!value) {
    return fallback;
  }
  return value.slice(0, 5);
}

export function getProfiles(): Promise<ProfileSummary[]> {
  return apiGet<ProfileSummary[]>('/v1/profiles');
}

export function getProfile(profileId: number): Promise<ProfileDetail> {
  return apiGet<ProfileDetail>(`/v1/profiles/${profileId}`);
}

export function createProfile(payload: CreateProfileRequest): Promise<ProfileDetail> {
  return apiPost<ProfileDetail, CreateProfileRequest>('/v1/profiles', payload);
}

export function updateProfile(
  profileId: number,
  payload: UpdateProfileRequest,
): Promise<ProfileDetail> {
  return apiPatch<ProfileDetail, UpdateProfileRequest>(`/v1/profiles/${profileId}`, payload);
}

export function deleteProfile(profileId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}`);
}
