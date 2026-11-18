import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/lib/auth';

/** 비인증 사용자를 /login으로 리다이렉트하는 보호 라우트 */
export function ProtectedRoute() {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <main className="safe-viewport-padding flex min-h-dvh items-center justify-center bg-canvas text-muted-foreground">
        <p role="status" className="text-base font-medium">
          로그인 상태를 확인하는 중...
        </p>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

/** 이미 로그인된 사용자가 /login, /signup 접근 시 홈으로 이동 */
export function GuestRoute() {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <main className="safe-viewport-padding flex min-h-dvh items-center justify-center bg-canvas text-muted-foreground">
        <p role="status" className="text-base font-medium">
          잠시만 기다려 주세요...
        </p>
      </main>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
