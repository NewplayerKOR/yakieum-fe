import { useEffect, useRef } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router';
import { GuestRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { FamilyDashboardSection } from '@/components/intake/FamilyDashboardSection';
import { SafetyOnboardingCard } from '@/components/intake/SafetyOnboardingCard';
import { TodayIntakeSection } from '@/components/intake/TodayIntakeSection';
import { AppShell } from '@/components/layout/AppShell';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ProfileAvatar } from '@/components/ui/profile-avatar';
import { PageInitSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import { useProfileContext } from '@/lib/profile';
import { CalendarPage } from '@/pages/CalendarPage';
import { LandingPage } from '@/pages/LandingPage';
import { LegalPage } from '@/pages/LegalPage';
import { MedicalReportPage } from '@/pages/MedicalReportPage';
import { MedicationsPage } from '@/pages/MedicationsPage';
import { ProfilesPage } from '@/pages/ProfilesPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';
import { SignupPage } from '@/pages/auth/SignupPage';
import { RELATIONSHIP_LABELS, formatTimeForInput } from '@/services/profile.service';
import { RelationshipType } from '@/types/enums';

function parsePositiveIntList(raw: string | null): number[] {
  if (!raw) {
    return [];
  }
  const seen = new Set<number>();
  const result: number[] = [];
  for (const part of raw.split(',')) {
    const parsed = Number(part.trim());
    if (Number.isInteger(parsed) && parsed > 0 && !seen.has(parsed)) {
      seen.add(parsed);
      result.push(parsed);
    }
  }
  return result;
}

function HomePage({
  highlightLogId = null,
  highlightLogIds = [],
  highlightGroupName = null,
  notificationType = null,
  checkedByUserName = null,
}: {
  highlightLogId?: number | null;
  highlightLogIds?: number[];
  highlightGroupName?: string | null;
  notificationType?: string | null;
  checkedByUserName?: string | null;
} = {}) {
  const { user } = useAuth();
  const { selectedProfileId, selectedProfile, profileDetail, selectProfile } = useProfileContext();
  const [searchParams] = useSearchParams();

  const canEdit = selectedProfile ? selectedProfile.myRole !== 'VIEWER' : false;
  const queryLogId = Number(searchParams.get('intakeLogId'));
  const resolvedHighlightLogId =
    highlightLogId ?? (Number.isInteger(queryLogId) && queryLogId > 0 ? queryLogId : null);
  const queryLogIds = parsePositiveIntList(searchParams.get('intakeLogIds'));
  const resolvedHighlightLogIds = Array.from(
    new Set([
      ...(resolvedHighlightLogId ? [resolvedHighlightLogId] : []),
      ...highlightLogIds,
      ...queryLogIds,
    ]),
  );
  const queryGroupName = searchParams.get('groupName')?.trim() || null;
  const resolvedHighlightGroupName = highlightGroupName ?? queryGroupName;
  const queryNotificationType = searchParams.get('notificationType')?.trim() || null;
  const resolvedNotificationType = notificationType ?? queryNotificationType;
  const queryCheckedByUserName = searchParams.get('checkedByUserName')?.trim() || null;
  const resolvedCheckedByUserName = checkedByUserName ?? queryCheckedByUserName;

  const homeHeadingText = selectedProfile
    ? `${selectedProfile.name} (${RELATIONSHIP_LABELS[selectedProfile.relationship]}) 프로필의 복약 현황`
    : user
      ? `${user.name}님, 오늘의 복약을 확인하세요.`
      : '오늘의 복약 현황';

  return (
    <div className="space-y-6 lg:space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          {selectedProfile && (
            <ProfileAvatar
              name={selectedProfile.name}
              imageUrl={selectedProfile.profileImageUrl}
              size="lg"
              decorative
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <h1
              tabIndex={-1}
              className="text-2xl font-bold tracking-tight text-foreground break-words focus:outline-none sm:text-3xl lg:text-[2rem]"
            >
              {homeHeadingText}
            </h1>
          </div>
        </div>
        <Link to="/profiles" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          프로필 관리
        </Link>
      </section>

      <FamilyDashboardSection
        selectedProfileId={selectedProfileId}
        onSelectProfile={(nextProfileId) => selectProfile(nextProfileId)}
      />

      {profileDetail &&
        selectedProfile &&
        selectedProfile.relationship === RelationshipType.SELF &&
        selectedProfile.myRole === 'OWNER' && (
          <SafetyOnboardingCard
            key={profileDetail.profileId}
            profile={profileDetail}
            userId={user?.userId ?? null}
          />
        )}

      <div className="grid grid-cols-1 gap-6 @[58rem]/main:grid-cols-12 @[58rem]/main:items-start @[58rem]/main:gap-8">
        <div className="workspace-column @[58rem]/main:col-span-8">
          {selectedProfileId !== null && (
            <TodayIntakeSection
              profileId={selectedProfileId}
              canEdit={canEdit}
              highlightLogId={resolvedHighlightLogId}
              highlightLogIds={resolvedHighlightLogIds}
              highlightGroupName={resolvedHighlightGroupName}
              notificationType={resolvedNotificationType}
              checkedByUserName={resolvedCheckedByUserName}
            />
          )}
        </div>

        {profileDetail && (
          <aside className="workspace-column space-y-6 @[58rem]/main:sticky @[58rem]/main:top-24 @[58rem]/main:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>생활 시간대 요약</CardTitle>
                <CardDescription>
                  미복용 유예 기준: {profileDetail.missedThresholdMinutes}분
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-base @[28rem]:grid-cols-4">
                <div className="min-w-0 rounded-xl bg-subtle p-3.5">
                  <span className="block text-sm text-caption">아침</span>
                  <span className="font-semibold tabular-nums lg:text-lg">
                    {formatTimeForInput(profileDetail.morningSlotTime)}
                  </span>
                </div>
                <div className="min-w-0 rounded-xl bg-subtle p-3.5">
                  <span className="block text-sm text-caption">점심</span>
                  <span className="font-semibold tabular-nums lg:text-lg">
                    {formatTimeForInput(profileDetail.lunchSlotTime)}
                  </span>
                </div>
                <div className="min-w-0 rounded-xl bg-subtle p-3.5">
                  <span className="block text-sm text-caption">저녁</span>
                  <span className="font-semibold tabular-nums lg:text-lg">
                    {formatTimeForInput(profileDetail.dinnerSlotTime)}
                  </span>
                </div>
                <div className="min-w-0 rounded-xl bg-subtle p-3.5">
                  <span className="block text-sm text-caption">취침 전</span>
                  <span className="font-semibold tabular-nums lg:text-lg">
                    {formatTimeForInput(profileDetail.bedtimeSlotTime)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="hidden @[58rem]/main:block">
              <CardHeader className="pb-3">
                <CardTitle>빠른 작업</CardTitle>
                <CardDescription>자주 사용하는 복약 관리 기능으로 바로 이동합니다.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <Link
                  to="/medications"
                  className={buttonVariants({ variant: 'secondary', className: 'w-full justify-start' })}
                >
                  복용 약물 · 처방전 등록
                </Link>
                <Link
                  to="/calendar"
                  className={buttonVariants({ variant: 'outline', className: 'w-full justify-start' })}
                >
                  월간 캘린더 · 순응도 통계
                </Link>
                <Link
                  to="/report"
                  className={buttonVariants({ variant: 'outline', className: 'w-full justify-start' })}
                >
                  병원·약국 복약 리포트 출력
                </Link>
              </CardContent>
            </Card>
          </aside>
        )}
      </div>
    </div>
  );
}

function ProfileIntakeRoutePage() {
  const { profileId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { selectedProfileId, selectProfile } = useProfileContext();
  const syncedRouteProfileIdRef = useRef<number | null>(null);
  const hasMatchedRouteProfileRef = useRef(false);

  const parsedProfileId = Number(profileId);
  const validProfileId =
    Number.isInteger(parsedProfileId) && parsedProfileId > 0 ? parsedProfileId : null;
  const rawLogId = Number(searchParams.get('intakeLogId'));
  const highlightLogId = Number.isInteger(rawLogId) && rawLogId > 0 ? rawLogId : null;
  const highlightLogIds = parsePositiveIntList(searchParams.get('intakeLogIds'));
  const highlightGroupName = searchParams.get('groupName')?.trim() || null;
  const notificationType = searchParams.get('notificationType')?.trim() || null;
  const checkedByUserName = searchParams.get('checkedByUserName')?.trim() || null;

  useEffect(() => {
    if (validProfileId === null) {
      return;
    }
    if (syncedRouteProfileIdRef.current !== validProfileId) {
      syncedRouteProfileIdRef.current = validProfileId;
      hasMatchedRouteProfileRef.current = selectedProfileId === validProfileId;
      if (selectedProfileId !== validProfileId) {
        void selectProfile(validProfileId);
      }
      return;
    }
    if (selectedProfileId === validProfileId) {
      hasMatchedRouteProfileRef.current = true;
      return;
    }
    // 딥링크 진입 이후 헤더 ProfileSwitcher로 다른 프로필을 선택한 경우 홈으로 전환해 되돌림을 방지한다.
    if (hasMatchedRouteProfileRef.current && selectedProfileId !== null) {
      void navigate('/', { replace: true });
    }
  }, [navigate, selectProfile, selectedProfileId, validProfileId]);

  const isRouteProfileActive = validProfileId === null || selectedProfileId === validProfileId;

  return (
    <HomePage
      highlightLogId={isRouteProfileActive ? highlightLogId : null}
      highlightLogIds={isRouteProfileActive ? highlightLogIds : []}
      highlightGroupName={isRouteProfileActive ? highlightGroupName : null}
      notificationType={isRouteProfileActive ? notificationType : null}
      checkedByUserName={isRouteProfileActive ? checkedByUserName : null}
    />
  );
}

function ProfileMedicationsRoutePage() {
  const { profileId } = useParams();
  const navigate = useNavigate();
  const { selectedProfileId, selectProfile } = useProfileContext();
  const syncedRouteProfileIdRef = useRef<number | null>(null);
  const hasMatchedRouteProfileRef = useRef(false);

  const parsedProfileId = Number(profileId);
  const validProfileId =
    Number.isInteger(parsedProfileId) && parsedProfileId > 0 ? parsedProfileId : null;

  useEffect(() => {
    if (validProfileId === null) {
      return;
    }
    if (syncedRouteProfileIdRef.current !== validProfileId) {
      syncedRouteProfileIdRef.current = validProfileId;
      hasMatchedRouteProfileRef.current = selectedProfileId === validProfileId;
      if (selectedProfileId !== validProfileId) {
        void selectProfile(validProfileId);
      }
      return;
    }
    if (selectedProfileId === validProfileId) {
      hasMatchedRouteProfileRef.current = true;
      return;
    }
    if (hasMatchedRouteProfileRef.current && selectedProfileId !== null) {
      void navigate('/medications', { replace: true });
    }
  }, [navigate, selectProfile, selectedProfileId, validProfileId]);

  return <MedicationsPage />;
}

function ProtectedShellLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/**
 * `/` 루트 인증 분기 라우트.
 * 로그인 상태에서는 소개 페이지를 절대 노출하지 않고 즉시 AppShell + HomePage를 렌더링하며,
 * 비로그인 최초 방문자에게는 서비스 소개 페이지(LandingPage)를 표시한다.
 */
function RootEntryRoute() {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <PageInitSkeleton label="로그인 상태를 확인하는 중..." />;
  }

  if (isAuthenticated) {
    return (
      <AppShell>
        <HomePage />
      </AppShell>
    );
  }

  return <LandingPage />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootEntryRoute />} />
      <Route path="/terms" element={<LegalPage documentId="terms" />} />
      <Route path="/privacy" element={<LegalPage documentId="privacy" />} />

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>
      <Route path="/auth/callback/:provider" element={<OAuthCallbackPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<ProtectedShellLayout />}>
          <Route path="/profiles" element={<ProfilesPage />} />
          <Route path="/profiles/:profileId/intake-logs" element={<ProfileIntakeRoutePage />} />
          <Route path="/profiles/:profileId/medications" element={<ProfileMedicationsRoutePage />} />
          <Route path="/medications" element={<MedicationsPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/report" element={<MedicalReportPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
