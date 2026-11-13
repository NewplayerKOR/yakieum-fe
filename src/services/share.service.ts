import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { ProfileRole, ShareRole, ShareStatus } from '@/types/enums';

export interface CreateShareInviteRequest {
  shareRole: ShareRole;
  receiveMissedAlert: boolean;
  validHours?: number;
}

export interface ShareInviteResponse {
  shareId: number;
  profileId: number;
  inviteCode: string;
  shareRole: ShareRole;
  receiveMissedAlert: boolean;
  inviteExpiresAt: string;
  status: ShareStatus;
}

export interface AcceptShareInviteRequest {
  inviteCode: string;
}

export interface AcceptShareInviteResponse {
  shareId: number;
  profileId: number;
  profileName: string;
  ownerName: string;
  shareRole: ShareRole;
  receiveMissedAlert: boolean;
  status: ShareStatus;
}

export interface ProfileShareItem {
  shareId: number;
  profileId?: number;
  sharedUserId: number | null;
  sharedUserName: string | null;
  sharedUserEmail: string | null;
  inviteCode: string | null;
  inviteExpiresAt: string | null;
  shareRole: ShareRole;
  receiveMissedAlert: boolean;
  status: ShareStatus;
}

export interface UpdateProfileShareRequest {
  shareRole?: ShareRole;
  receiveMissedAlert?: boolean;
}

interface RawSharedUser {
  userId?: number | null;
  id?: number | null;
  name?: string | null;
  email?: string | null;
}

interface RawProfileShareItem {
  shareId: number;
  profileId?: number;
  sharedUserId?: number | null;
  sharedUserName?: string | null;
  sharedUserEmail?: string | null;
  sharedUser?: RawSharedUser | null;
  memberName?: string | null;
  memberEmail?: string | null;
  inviteCode?: string | null;
  inviteExpiresAt?: string | null;
  shareRole: ShareRole;
  receiveMissedAlert: boolean;
  status: ShareStatus;
}

export const PROFILE_ROLE_LABELS: Record<ProfileRole, string> = {
  OWNER: '소유자',
  CAREGIVER_EDITOR: '공동 관리자',
  VIEWER: '열람 전용',
};

export const SHARE_ROLE_LABELS: Record<ShareRole, string> = {
  CAREGIVER_EDITOR: '공동 관리자',
  VIEWER: '열람 전용',
};

export const SHARE_STATUS_LABELS: Record<ShareStatus, string> = {
  PENDING: '수락 대기',
  ACCEPTED: '공유 중',
  REVOKED: '권한 회수됨',
};

/** 백엔드 GET .../shares 응답이 평탄화/중첩 어떤 형태여도 일관된 모델로 정규화 */
export function normalizeProfileShareItem(raw: RawProfileShareItem): ProfileShareItem {
  return {
    shareId: raw.shareId,
    profileId: raw.profileId,
    sharedUserId: raw.sharedUserId ?? raw.sharedUser?.userId ?? raw.sharedUser?.id ?? null,
    sharedUserName:
      raw.sharedUserName ?? raw.memberName ?? raw.sharedUser?.name ?? null,
    sharedUserEmail:
      raw.sharedUserEmail ?? raw.memberEmail ?? raw.sharedUser?.email ?? null,
    inviteCode: raw.inviteCode ?? null,
    inviteExpiresAt: raw.inviteExpiresAt ?? null,
    shareRole: raw.shareRole,
    receiveMissedAlert: raw.receiveMissedAlert,
    status: raw.status,
  };
}

export function createShareInvite(
  profileId: number,
  payload: CreateShareInviteRequest,
): Promise<ShareInviteResponse> {
  return apiPost<ShareInviteResponse, CreateShareInviteRequest>(
    `/v1/profiles/${profileId}/shares/invite`,
    payload,
  );
}

export function acceptShareInvite(
  payload: AcceptShareInviteRequest,
): Promise<AcceptShareInviteResponse> {
  return apiPost<AcceptShareInviteResponse, AcceptShareInviteRequest>(
    '/v1/profiles/shares/accept',
    payload,
  );
}

export async function getProfileShares(profileId: number): Promise<ProfileShareItem[]> {
  const items = await apiGet<RawProfileShareItem[]>(`/v1/profiles/${profileId}/shares`);
  return items.map(normalizeProfileShareItem);
}

export async function updateProfileShare(
  profileId: number,
  shareId: number,
  payload: UpdateProfileShareRequest,
): Promise<ProfileShareItem> {
  const updated = await apiPatch<RawProfileShareItem, UpdateProfileShareRequest>(
    `/v1/profiles/${profileId}/shares/${shareId}`,
    payload,
  );
  return normalizeProfileShareItem(updated);
}

export function deleteProfileShare(profileId: number, shareId: number): Promise<null> {
  return apiDelete<null>(`/v1/profiles/${profileId}/shares/${shareId}`);
}
