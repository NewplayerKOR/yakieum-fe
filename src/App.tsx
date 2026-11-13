import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, Clock, SkipForward } from 'lucide-react';
import { useState } from 'react';
import { Outlet, Route, Routes } from 'react-router';
import { GuestRoute, ProtectedRoute } from '@/components/auth/ProtectedRoute';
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
import { SettingsPage } from '@/pages/SettingsPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { OAuthCallbackPage } from '@/pages/auth/OAuthCallbackPage';
import { SignupPage } from '@/pages/auth/SignupPage';

interface HealthData {
  status: string;
  service: string;
}

/** 백엔드 헬스체크 엔드포인트(/api/health) 호출 */
function fetchHealth(): Promise<HealthData> {
  return apiGet<HealthData>('/health');
}

function HomePage() {
  const { user, activeProfileId } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          필로그 (phill-log)
        </h1>
        <p className="text-base text-muted-foreground">
          {user ? `${user.name}님, 오늘의 복약을 확인하세요.` : '복약 알림 및 다중 프로필 관리 서비스'}
          {activeProfileId ? ` (활성 프로필 #${activeProfileId})` : ''}
        </p>
      </section>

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

function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">후속 Phase 작업에서 상세 기능이 구현됩니다.</p>
      </CardContent>
    </Card>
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
          <Route
            path="/medications"
            element={<PlaceholderPage title="복용 약물" description="등록된 약물 및 의약품 검색" />}
          />
          <Route
            path="/calendar"
            element={<PlaceholderPage title="월간 캘린더" description="일자별 복약 달성 현황" />}
          />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
