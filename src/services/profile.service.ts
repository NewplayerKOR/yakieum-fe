import { EXTENDED_API_TIMEOUT_MS, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { Gender, ProfileRole, RelationshipType } from '@/types/enums';

export const MAX_PROFILE_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PROFILE_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AgeGroupWarningTarget = 'CHILD' | 'SENIOR' | 'ADULT' | 'UNKNOWN';

export interface ProfileSummary {
  profileId: number;
  name: string;
  relationship: RelationshipType;
  birthDate: string | null;
  ageGroupWarningTarget: AgeGroupWarningTarget;
  pregnantOrNursing: boolean;
  profileImageUrl?: string | null;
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
  profileImageUrl?: string | null;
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

/** 프로필 아바타 업로드 이미지의 MIME 형식(JPG/PNG/WEBP)과 크기(최대 5MB)를 사전 검증한다 */
export function validateProfileImageFile(file: File | null | undefined): string | null {
  if (!file || file.size <= 0) {
    return '업로드할 프로필 이미지 파일을 선택해 주세요.';
  }
  const normalizedType = file.type.toLowerCase();
  if (
    !ALLOWED_PROFILE_IMAGE_MIME_TYPES.includes(
      normalizedType as (typeof ALLOWED_PROFILE_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return 'JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.';
  }
  if (file.size > MAX_PROFILE_IMAGE_SIZE_BYTES) {
    return '프로필 이미지는 최대 5MB까지 업로드할 수 있습니다.';
  }
  return null;
}

export function uploadProfileImage(profileId: number, file: File): Promise<ProfileDetail> {
  const validationError = validateProfileImageFile(file);
  if (validationError) {
    return Promise.reject(new Error(validationError));
  }
  const formData = new FormData();
  formData.append('file', file);
  return apiPost<ProfileDetail, FormData>(`/v1/profiles/${profileId}/image`, formData, {
    timeout: EXTENDED_API_TIMEOUT_MS,
    headers: {
      // apiClient 기본 application/json 헤더를 제거해 브라우저가 multipart boundary를 자동 지정하게 한다
      'Content-Type': undefined,
    },
  });
}

export function deleteProfileImage(profileId: number): Promise<ProfileDetail> {
  return apiDelete<ProfileDetail>(`/v1/profiles/${profileId}/image`);
}
