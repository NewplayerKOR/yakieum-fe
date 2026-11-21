import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/lib/auth';
import { markSafetyOnboardingPending } from '@/lib/safety-onboarding';
import { cn } from '@/lib/utils';
import { getErrorMessage } from '@/types/error-codes';

export function OAuthCallbackPage() {
  const { provider } = useParams<{ provider: string }>();
  const [searchParams] = useSearchParams();
  const { oauth2Login } = useAuth();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function handleCallback() {
      const normalizedProvider = provider?.toLowerCase();
      if (normalizedProvider !== 'kakao' && normalizedProvider !== 'google') {
        setErrorMessage('지원하지 않는 소셜 로그인 제공자입니다.');
        return;
      }

      const oauthError = searchParams.get('error');
      if (oauthError) {
        setErrorMessage('소셜 로그인이 취소되었거나 실패했습니다.');
        return;
      }

      const code = searchParams.get('code');
      if (!code) {
        setErrorMessage('인가 코드(code)가 전달되지 않았습니다.');
        return;
      }

      try {
        const result = await oauth2Login(normalizedProvider, {
          authorizationCode: code,
          redirectUri: `${window.location.origin}/auth/callback/${normalizedProvider}`,
        });
        if (result?.isNewUser) {
          markSafetyOnboardingPending(result.defaultProfileId, result.userId);
        }
        if (!cancelled) {
          navigate('/', { replace: true });
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error, '소셜 로그인 처리에 실패했습니다.'));
        }
      }
    }

    void handleCallback();

    return () => {
      cancelled = true;
    };
  }, [navigate, oauth2Login, provider, searchParams]);

  return (
    <main className="safe-viewport-padding flex min-h-dvh items-center justify-center bg-canvas">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1">소셜 로그인 처리</CardTitle>
          <CardDescription>
            {errorMessage
              ? '로그인 중 문제가 발생했습니다.'
              : '계정 정보를 확인하고 있습니다. 잠시만 기다려 주세요.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMessage ? (
            <>
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              <Link to="/login" className={cn(buttonVariants(), 'w-full')}>
                로그인 화면으로 돌아가기
              </Link>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">인증 정보를 안전하게 교환 중입니다...</p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
