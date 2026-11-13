import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, Clock, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet, Route, Routes, useParams, useSearchParams } from 'react-router';
import { GuestRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { TodayIntakeSection } from '@/components/intake/TodayIntakeSection';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiGet } from '@/lib/api-client';
import { useAuth } from '@/lib/auth';
import { useProfileContext } from '@/lib/profile';
import { CalendarPage } from '@/pages/CalendarPage';
import { MedicationsPage } from '@/pages/MedicationsPage';
import { ProfilesPage } from '@/pages/ProfilesPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { SignupPage } from '@/pages/auth/SignupPage';
import { RELATIONSHIP_LABELS, formatTimeForInput } from '@/services/profile.service';

interface HealthData {
  status: string;
  service: string;
}

/** 백엔드 헬스체크 엔드포인트(/api/health) 호출 */
function fetchHealth(): Promise<HealthData> {
  return apiGet<HealthData>('/health');
}

function HomePage({ highlightLogId = null }: { highlightLogId?: number | null } = {}) {
  const { user } = useAuth();
  const { selectedProfileId, selectedProfile, profileDetail } = useProfileContext();
  const [searchParams] = useSearchParams();
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  const canEdit = selectedProfile ? selectedProfile.myRole !== 'VIEWER' : false;
  const queryLogId = Number(searchParams.get('intakeLogId'));
  const resolvedHighlightLogId =
    highlightLogId ?? (Number.isInteger(queryLogId) && queryLogId > 0 ? queryLogId : null);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            필로그 (phill-log)
          </h1>
          <p className="text-base text-muted-foreground">
            {selectedProfile
              ? `${selectedProfile.name} (${RELATIONSHIP_LABELS[selectedProfile.relationship]}) 프로필의 복약 현황`
              : user
                ? `${user.name}님, 오늘의 복약을 확인하세요.`
                : '복약 알림 및 다중 프로필 관리 서비스'}
          </p>
        </div>
        <Link to="/profiles">
          <Button variant="outline" size="sm">
            프로필 관리
          </Button>
        </Link>
      </section>

      {selectedProfileId !== null && (
        <TodayIntakeSection
          profileId={selectedProfileId}
          canEdit={canEdit}
          highlightLogId={resolvedHighlightLogId}
        />
      )}

      {profileDetail && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>생활 시간대 슬롯 요약</CardTitle>
            <CardDescription>
              미복용 유예 기준: {profileDetail.missedThresholdMinutes}분
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-xl bg-subtle p-3">
              <span className="block text-xs text-caption">아침</span>
              <span className="font-semibold">
                {formatTimeForInput(profileDetail.morningSlotTime)}
              </span>
            </div>
            <div className="rounded-xl bg-subtle p-3">
              <span className="block text-xs text-caption">점심</span>
              <span className="font-semibold">
                {formatTimeForInput(profileDetail.lunchSlotTime)}
              </span>
            </div>
            <div className="rounded-xl bg-subtle p-3">
              <span className="block text-xs text-caption">저녁</span>
              <span className="font-semibold">
                {formatTimeForInput(profileDetail.dinnerSlotTime)}
              </span>
            </div>
            <div className="rounded-xl bg-subtle p-3">
              <span className="block text-xs text-caption">취침 전</span>
              <span className="font-semibold">
                {formatTimeForInput(profileDetail.bedtimeSlotTime)}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>백엔드 연결 상태 (/api/health)</CardTitle>
          <CardDescription>로컬 개발 Proxy 연동 상태 확인</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-muted-foreground">확인 중...</p>}
          {isError && (
            <p className="text-sm font-medium text-missed-fg">
              연결 실패 (로컬 백엔드 실행 여부를 확인하세요)
            </p>
          )}
          {data && (
            <p className="text-sm font-semibold text-taken-fg">
              {data.status} ({data.service})
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>디자인 시스템 프리뷰</CardTitle>
          <CardDescription>
            복약 상태 배지와 48px+ 터치 타겟 기본 컴포넌트 구성
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge variant="taken">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              복용 완료 (TAKEN)
            </Badge>
            <Badge variant="pending">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              복용 대기 (PENDING)
            </Badge>
            <Badge variant="snoozed">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              다시 알림 (SNOOZED)
            </Badge>
            <Badge variant="missed">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              미복용 (MISSED)
            </Badge>
            <Badge variant="skipped">
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              건너뜀 (SKIPPED)
            </Badge>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setDialogOpen(true)}>먹었어요 (확인 모달)</Button>
            <Button variant="secondary">나중에 알림</Button>
            <Button variant="outline">건너뛰기</Button>
          </div>

          <div className="max-w-sm space-y-2">
            <Label htmlFor="sample-med-input">약물 검색 예시</Label>
            <Input id="sample-med-input" placeholder="예: 타이레놀정 500mg" />
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="복약 완료 확인"
        description="선택한 약물의 복용을 기록합니다."
      >
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setDialogOpen(false)}>
            취소
          </Button>
          <Button onClick={() => setDialogOpen(false)}>확인</Button>
        </div>
      </Dialog>
    </div>
  );
}

function ProfileIntakeRoutePage() {
  const { profileId } = useParams();
  const [searchParams] = useSearchParams();
  const { selectedProfileId, selectProfile } = useProfileContext();

  const parsedProfileId = Number(profileId);
  const validProfileId =
    Number.isInteger(parsedProfileId) && parsedProfileId > 0 ? parsedProfileId : null;
  const rawLogId = Number(searchParams.get('intakeLogId'));
  const highlightLogId = Number.isInteger(rawLogId) && rawLogId > 0 ? rawLogId : null;

  useEffect(() => {
    if (validProfileId !== null && validProfileId !== selectedProfileId) {
      void selectProfile(validProfileId);
    }
  }, [selectProfile, selectedProfileId, validProfileId]);

  return <HomePage highlightLogId={highlightLogId} />;
}

function ProtectedShellLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>
      <Route path="/auth/callback/:provider" element={<OAuthCallbackPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<ProtectedShellLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/profiles" element={<ProfilesPage />} />
          <Route path="/profiles/:profileId/intake-logs" element={<ProfileIntakeRoutePage />} />
          <Route path="/medications" element={<MedicationsPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
