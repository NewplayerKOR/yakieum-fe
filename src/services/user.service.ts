import { apiGet, apiPatch } from '@/lib/api-client';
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

export function getMyInfo(): Promise<UserMe> {
  return apiGet<UserMe>('/v1/users/me');
}

export function updateMyInfo(payload: UpdateUserMeRequest): Promise<UserMe> {
  return apiPatch<UserMe, UpdateUserMeRequest>('/v1/users/me', payload);
}
