import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, Pill } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth';
import { getErrorMessage } from '@/types/error-codes';

const BRAND_ICON_MODULES = import.meta.glob<string>(
  '../../assets/brands/*.{svg,png,webp}',
  { eager: true, import: 'default' },
);

function resolveBrandIconSrc(provider: 'kakao' | 'google'): string | null {
  const pattern = new RegExp(`/${provider}\\.(svg|png|webp)$`, 'i');
  for (const [path, url] of Object.entries(BRAND_ICON_MODULES)) {
    if (pattern.test(path)) {
      return url;
    }
  }
  return null;
}

const KAKAO_BRAND_ICON_SRC = resolveBrandIconSrc('kakao');
const GOOGLE_BRAND_ICON_SRC = resolveBrandIconSrc('google');

function SocialBrandIcon({ provider }: { provider: 'kakao' | 'google' }) {
  const assetSrc = provider === 'kakao' ? KAKAO_BRAND_ICON_SRC : GOOGLE_BRAND_ICON_SRC;
  if (assetSrc) {
    return (
      <img
        src={assetSrc}
        alt=""
        aria-hidden="true"
        data-brand-icon={provider}
        className="h-14 w-14 shrink-0 rounded-full object-contain"
      />
    );
  }

  if (provider === 'kakao') {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        data-brand-icon="kakao"
        className="h-14 w-14 shrink-0"
      >
        <circle cx="12" cy="12" r="12" fill="#FEE500" />
        <path
          d="M12 6.8C8.7 6.8 6 8.9 6 11.5c0 1.7 1.1 3.1 2.7 4l-.6 2.1c-.1.2.2.4.4.2l2.4-1.6c.4.1.7.1 1.1.1 3.3 0 6-2.1 6-4.7 0-2.7-2.7-4.8-6-4.8Z"
          fill="#191919"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-brand-icon="google"
      className="h-14 w-14 shrink-0"
    >
      <circle cx="12" cy="12" r="11.5" fill="#FFFFFF" stroke="#747775" />
      <path
        d="M17.6 12.2c0-.4 0-.8-.1-1.2H12v2.3h3.2c-.1.7-.6 1.4-1.2 1.8v1.5h2c1.1-1 1.6-2.6 1.6-4.4Z"
        fill="#4285F4"
      />
      <path
        d="M12 18c1.6 0 2.9-.5 3.9-1.4l-2-1.5c-.5.4-1.2.6-1.9.6-1.5 0-2.7-1-3.2-2.3H6.7v1.5C7.7 16.8 9.7 18 12 18Z"
        fill="#34A853"
      />
      <path
        d="M8.8 13.4c-.1-.4-.2-.9-.2-1.4s.1-1 .2-1.4V9.1H6.7C6.3 10 6 11 6 12s.3 2 .7 2.9l2.1-1.5Z"
        fill="#FBBC05"
      />
      <path
        d="M12 8.3c.9 0 1.6.3 2.2.9l1.7-1.7C14.9 6.6 13.6 6 12 6 9.7 6 7.7 7.2 6.7 9.1l2.1 1.5c.5-1.3 1.7-2.3 3.2-2.3Z"
        fill="#EA4335"
      />
    </svg>
  );
}

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, '이메일을 입력해 주세요.')
    .email('올바른 이메일 형식을 입력해 주세요.'),
  password: z.string().min(1, '비밀번호를 입력해 주세요.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const OAUTH_PLACEHOLDER_CLIENT_IDS: Record<'kakao' | 'google', string> = {
  kakao: 'your_kakao_rest_api_key',
  google: 'your_google_client_id',
};

function resolveOAuthClientId(provider: 'kakao' | 'google'): string | null {
  const raw =
    provider === 'kakao'
      ? import.meta.env.VITE_KAKAO_CLIENT_ID
      : import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed === OAUTH_PLACEHOLDER_CLIENT_IDS[provider]) {
    return null;
  }
  return trimmed;
}

function buildOAuthAuthorizeUrl(provider: 'kakao' | 'google'): string | null {
  const clientId = resolveOAuthClientId(provider);
  if (!clientId) {
    return null;
  }

  const redirectUri = `${window.location.origin}/auth/callback/${provider}`;

  if (provider === 'kakao') {
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
    });
    return `https://kauth.kakao.com/oauth/authorize?${params.toString()}`;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login(values);
      navigate(from, { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, '로그인에 실패했습니다.'));
    }
  };

  const handleOAuthLogin = (provider: 'kakao' | 'google') => {
    setServerError(null);
    const authorizeUrl = buildOAuthAuthorizeUrl(provider);
    if (!authorizeUrl) {
      const envName = provider === 'kakao' ? 'VITE_KAKAO_CLIENT_ID' : 'VITE_GOOGLE_CLIENT_ID';
      setServerError(`소셜 로그인 설정(${envName})이 구성되지 않았습니다.`);
      return;
    }
    window.location.assign(authorizeUrl);
  };

  return (
    <main className="safe-viewport-padding flex min-h-dvh flex-col items-center justify-center bg-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage text-icon-on-sage">
            <Pill className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">약이음 로그인</h1>
          <p className="text-sm text-muted-foreground">
            가족과 함께 챙기는 안전한 복약 기록
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>이메일로 로그인</CardTitle>
            <CardDescription>가입하신 이메일과 비밀번호를 입력해 주세요.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">이메일</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="user@yakieum.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'login-email-error' : undefined}
                  {...register('email')}
                />
                {errors.email && (
                  <p
                    id="login-email-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.email.message}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="login-password">비밀번호</Label>
                  <Link
                    to="/forgot-password"
                    className="touch-target-expand inline-flex items-center rounded text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    비밀번호 찾기
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    placeholder="비밀번호 입력"
                    className="pr-12"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 표시'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex min-w-12 cursor-pointer items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p
                    id="login-password-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.password.message}</span>
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? '로그인 중...' : '로그인'}
              </Button>
            </form>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <span className="w-full border-t border-border-subtle" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-surface px-3 text-caption">간편 로그인</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                aria-label="카카오로 시작하기"
                title="카카오로 시작하기"
                onClick={() => handleOAuthLogin('kakao')}
                className="inline-flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-xs transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <SocialBrandIcon provider="kakao" />
              </button>
              <button
                type="button"
                aria-label="Google로 시작하기"
                title="Google로 시작하기"
                onClick={() => handleOAuthLogin('google')}
                className="inline-flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-xs transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <SocialBrandIcon provider="google" />
              </button>
            </div>

            <div className="space-y-2 text-center text-sm text-muted-foreground">
              <p>
                아직 계정이 없으신가요?{' '}
                <Link
                  to="/signup"
                  className="rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  회원가입
                </Link>
              </p>
              <p>
                <Link
                  to="/"
                  className="touch-target-expand inline-flex items-center rounded font-medium text-muted-foreground hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  서비스 소개 보기
                </Link>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
