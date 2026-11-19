import { apiDelete, apiGet, apiPatch } from '@/lib/api-client';
import type { AuthProvider } from '@/types/enums';

export interface UserMe {
  userId: number;
  email: string;
  name: string;
  authProvider: AuthProvider;
  pushEnabled: boolean;
  timezone: string;
  createdAt: string;
}

export interface UpdateUserMeRequest {
  name?: string;
  pushEnabled?: boolean;
  timezone?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteAccountRequest {
  currentPassword?: string | null;
}

export function getMyInfo(): Promise<UserMe> {
  return apiGet<UserMe>('/v1/users/me');
}

export function updateMyInfo(payload: UpdateUserMeRequest): Promise<UserMe> {
  return apiPatch<UserMe, UpdateUserMeRequest>('/v1/users/me', payload);
}

export function changeMyPassword(payload: ChangePasswordRequest): Promise<null> {
  return apiPatch<null, ChangePasswordRequest>('/v1/users/me/password', payload);
}

export function deleteMyAccount(payload?: DeleteAccountRequest): Promise<null> {
  return apiDelete<null>(
    '/v1/users/me',
    payload !== undefined ? { data: payload } : undefined,
  );
}
