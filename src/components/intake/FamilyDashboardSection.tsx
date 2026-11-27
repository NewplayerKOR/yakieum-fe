import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Bell, Clock, Package, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { cn } from '@/lib/utils';
import * as dashboardService from '@/services/dashboard.service';
import { formatIsoTime } from '@/services/intake.service';
import { RELATIONSHIP_LABELS } from '@/services/profile.service';
import { getErrorMessage } from '@/types/error-codes';

interface FamilyDashboardSectionProps {
  selectedProfileId: number | null;
  onSelectProfile: (profileId: number) => void | Promise<void>;
}

const ACCESS_ROLE_LABELS: Record<string, string> = {
  OWNER: '소유자',
  CAREGIVER_EDITOR: '공동 관리',
  VIEWER: '열람 전용',
};

function getAdherenceTier(rate: number): 'high' | 'medium' | 'low' {
  if (rate >= 80) return 'high';
  if (rate >= 50) return 'medium';
  return 'low';
}

/**
 * 소유 및 공유받은 전체 프로필의 오늘 복약 현황을 한눈에 집계·전환하는 대시보드 섹션.
 */
export function FamilyDashboardSection({
  selectedProfileId,
  onSelectProfile,
}: FamilyDashboardSectionProps) {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', 'today'],
    queryFn: () => dashboardService.getFamilyTodayDashboard(),
  });

  if (dashboardQuery.isLoading) {
    return (
      <Card>
        <CardContent className="py-5">
          <p className="text-sm text-muted-foreground">전체 프로필 오늘 복약 현황을 불러오는 중...</p>
        </CardContent>
      </Card>
    );
  }

  if (dashboardQuery.isError) {
    return (
      <Card>
        <CardContent className="py-5">
          <p role="alert" className="text-sm font-medium text-missed-fg">
            {getErrorMessage(dashboardQuery.error, '전체 프로필 오늘 복약 현황을 불러오지 못했습니다.')}
          </p>
        </CardContent>
      </Card>
    );
  }

  const data = dashboardQuery.data;
  if (!data || data.profiles.length === 0) {
    return null;
  }

  return (
    <section aria-label="전체 프로필 오늘 복약 대시보드">
      <Card>
        <CardHeader className="pb-4">
          <div
            data-testid="family-dashboard-header"
            className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 shrink-0 text-icon-brand" aria-hidden="true" />
                <CardTitle>전체 프로필 오늘 복약 대시보드</CardTitle>
              </div>
              <CardDescription>
                {data.date} 기준 관리 중인 {data.totalProfiles}명의 복약 진행 현황입니다. 카드를
                누르면 해당 프로필로 전환됩니다.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="pending">
                예정·대기 {data.totalPendingCount}건
              </Badge>
              <Badge variant={data.totalMissedCount > 0 ? 'missed' : 'outline'}>
                미복용 {data.totalMissedCount}건
              </Badge>
              {data.unreadNotificationCount > 0 && (
                <Badge variant="default">
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  미읽음 {data.unreadNotificationCount}건
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.profiles.map((profile) => {
              const isSelected = selectedProfileId === profile.profileId;
              const rate = Math.min(100, Math.max(0, profile.adherenceRate));
              return (
                <button
                  key={profile.profileId}
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => void onSelectProfile(profile.profileId)}
                  className={cn(
                    'flex w-full cursor-pointer flex-col gap-3 rounded-xl border p-4 text-left transition-[border-color,background-color,transform] active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    isSelected
                      ? 'border-primary bg-sage/35'
                      : 'border-border-subtle bg-subtle/50 hover:border-border hover:bg-subtle',
                  )}
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <ProfileAvatar
                        name={profile.profileName}
                        imageUrl={profile.profileImageUrl}
                        size="sm"
                        decorative
                      />
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="min-w-0 max-w-full text-base font-bold text-foreground break-words">
                          {profile.profileName}
                        </span>
                        <Badge variant="outline" className="px-2 py-0.5 text-xs">
                          {RELATIONSHIP_LABELS[profile.relationship] ?? profile.relationship}
                        </Badge>
                        <Badge variant="default" className="px-2 py-0.5 text-xs">
                          {ACCESS_ROLE_LABELS[profile.accessRole] ?? profile.accessRole}
                        </Badge>
                      </div>
                    </div>
                    <span className="text-base font-extrabold tabular-nums text-primary">
                      {profile.adherenceRate.toFixed(0)}%
                    </span>
                  </div>

                  <progress
                    aria-label={`${profile.profileName} 오늘 복약 달성률`}
                    aria-valuetext={`${profile.adherenceRate.toFixed(1)}%`}
                    value={rate}
                    max={100}
                    data-track="subtle"
                    data-adherence-tier={getAdherenceTier(rate)}
                    className="adherence-progress block h-2.5 w-full"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      완료 {profile.takenCount}/{profile.totalCount}건
                      {profile.missedCount > 0 ? ` · 미복용 ${profile.missedCount}건` : ''}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {profile.nextPendingTime && (
                        <span className="inline-flex items-center gap-1 font-medium text-foreground tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-icon-muted" aria-hidden="true" />
                          다음 {formatIsoTime(profile.nextPendingTime)}
                        </span>
                      )}
                      {profile.lowStockMedicationCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-warning-fg">
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                          잔여 부족 {profile.lowStockMedicationCount}건
                        </span>
                      )}
                      {profile.missedCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-missed-fg">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          확인 필요
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
