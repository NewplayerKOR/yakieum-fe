import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Mail, Pill } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as authService from '@/services/auth.service';
import { getErrorMessage } from '@/types/error-codes';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, '이메일을 입력해 주세요.')
    .email('올바른 이메일 형식을 입력해 주세요.'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    try {
      await authService.requestPasswordReset(values.email);
      setSubmittedEmail(values.email.trim());
    } catch (error) {
      setServerError(getErrorMessage(error, '비밀번호 재설정 안내 요청에 실패했습니다.'));
    }
  };

  return (
    <main className="safe-viewport-padding flex min-h-dvh flex-col items-center justify-center bg-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage text-icon-on-sage">
            <Pill className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">비밀번호 찾기</h1>
          <p className="text-sm text-muted-foreground">
            가입하신 이메일로 비밀번호 재설정 안내를 보내드립니다.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>이메일 인증 요청</CardTitle>
            <CardDescription>
              이메일 계정으로 가입하신 주소를 입력해 주세요. (소셜 계정은 해당 플랫폼 로그인을
              이용해 주세요.)
            </CardDescription>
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

            {submittedEmail ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-taken-border bg-taken-bg px-4 py-3.5 text-sm font-medium text-taken-fg"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p>입력하신 이메일로 비밀번호 재설정 안내를 발송했습니다.</p>
                    <p className="text-xs font-normal">
                      메일함을 확인해 15분 이내에 재설정 링크를 열어 새 비밀번호를 설정해 주세요.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Link
                    to="/reset-password"
                    className={buttonVariants({ variant: 'default', className: 'flex-1' })}
                  >
                    재설정 코드 직접 입력
                  </Link>
                  <Link
                    to="/login"
                    className={buttonVariants({ variant: 'outline', className: 'flex-1' })}
                  >
                    로그인으로 돌아가기
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email">이메일</Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    autoComplete="username"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="done"
                    required
                    placeholder="user@yakieum.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'forgot-email-error' : undefined}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p
                      id="forgot-email-error"
                      className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{errors.email.message}</span>
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting ? '발송 요청 중...' : '비밀번호 재설정 안내 받기'}
                </Button>
              </form>
            )}

            <p className="text-center text-sm text-muted-foreground">
              비밀번호가 기억나셨나요?{' '}
              <Link
                to="/login"
                className="rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                로그인
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
