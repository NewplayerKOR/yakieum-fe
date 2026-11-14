import { useEffect } from 'react';
import { Link, Outlet, Route, Routes, useParams, useSearchParams } from 'react-router';
import { GuestRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { TodayIntakeSection } from '@/components/intake/TodayIntakeSection';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
}: {
  highlightLogId?: number | null;
  highlightLogIds?: number[];
  highlightGroupName?: string | null;
} = {}) {
  const { user } = useAuth();
  const { selectedProfileId, selectedProfile, profileDetail } = useProfileContext();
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

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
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
          highlightLogIds={resolvedHighlightLogIds}
          highlightGroupName={resolvedHighlightGroupName}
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
  const highlightLogIds = parsePositiveIntList(searchParams.get('intakeLogIds'));
  const highlightGroupName = searchParams.get('groupName')?.trim() || null;

  useEffect(() => {
    if (validProfileId !== null && validProfileId !== selectedProfileId) {
      void selectProfile(validProfileId);
    }
  }, [selectProfile, selectedProfileId, validProfileId]);

  return (
    <HomePage
      highlightLogId={highlightLogId}
      highlightLogIds={highlightLogIds}
      highlightGroupName={highlightGroupName}
    />
  );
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
