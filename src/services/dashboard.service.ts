import { apiGet } from '@/lib/api-client';
import type { ProfileRole, RelationshipType } from '@/types/enums';

export interface DashboardProfileSummary {
  profileId: number;
  profileName: string;
  relationship: RelationshipType;
  profileImageUrl?: string | null;
  accessRole: ProfileRole;
  totalCount: number;
  takenCount: number;
  pendingCount: number;
  snoozedCount: number;
  missedCount: number;
  skippedCount: number;
  adherenceRate: number;
  nextPendingTime: string | null;
  lowStockMedicationCount: number;
}

export interface FamilyTodayDashboardResponse {
  date: string;
  totalProfiles: number;
  totalPendingCount: number;
  totalMissedCount: number;
  unreadNotificationCount: number;
  profiles: DashboardProfileSummary[];
}

export function getFamilyTodayDashboard(date?: string): Promise<FamilyTodayDashboardResponse> {
  return apiGet<FamilyTodayDashboardResponse>('/v1/dashboard/today', {
    params: date ? { date } : undefined,
  });
}
