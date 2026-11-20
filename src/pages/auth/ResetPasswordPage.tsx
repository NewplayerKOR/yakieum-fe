import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Pill } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as authService from '@/services/auth.service';
import { ApiError, ErrorCode, getErrorMessage } from '@/types/error-codes';

const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, '이메일로 전달받은 재설정 토큰을 입력해 주세요.'),
    newPassword: z
      .string()
      .min(8, '새 비밀번호는 8자 이상 입력해 주세요.')
      .max(100, '새 비밀번호는 100자 이하로 입력해 주세요.')
      .refine((value) => !/\s/.test(value), '새 비밀번호에는 공백을 포함할 수 없습니다.'),
    confirmPassword: z.string().min(1, '새 비밀번호 확인을 입력해 주세요.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: '새 비밀번호와 일치하지 않습니다.',
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const queryToken = searchParams.get('token')?.trim() ?? '';

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [tokenExpiredError, setTokenExpiredError] = useState(false);
  const [completed, setCompleted] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
    defaultValues: {
      token: queryToken,
      newPassword: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    if (queryToken) {
      setValue('token', queryToken);
    }
  }, [queryToken, setValue]);

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null);
    setTokenExpiredError(false);
    try {
      await authService.confirmPasswordReset({
        token: values.token,
        newPassword: values.newPassword,
      });
      setCompleted(true);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === ErrorCode.AUTH_PASSWORD_RESET_TOKEN_INVALID
      ) {
        setTokenExpiredError(true);
      }
      setServerError(getErrorMessage(error, '비밀번호 재설정에 실패했습니다.'));
    }
  };

  return (
    <main className="safe-viewport-padding flex min-h-dvh flex-col items-center justify-center bg-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage text-icon-on-sage">
            <Pill className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">새 비밀번호 설정</h1>
          <p className="text-sm text-muted-foreground">
            안전한 새 비밀번호를 입력해 계정 재설정을 완료하세요.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>비밀번호 재설정 확정</CardTitle>
            <CardDescription>
              재설정 완료 시 보안을 위해 기존 모든 기기의 로그인 세션은 즉시 해제됩니다.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {serverError && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">{serverError}</span>
                </div>
                {tokenExpiredError && (
                  <p className="text-xs font-normal">
                    링크 유효 시간(15분)이 지났거나 이미 사용되었습니다.{' '}
                    <Link to="/forgot-password" className="font-semibold underline">
                      비밀번호 찾기에서 다시 요청하기
                    </Link>
                  </p>
                )}
              </div>
            )}

            {completed ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-taken-border bg-taken-bg px-4 py-3.5 text-sm font-medium text-taken-fg"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>비밀번호가 성공적으로 변경되었습니다. 새 비밀번호로 로그인해 주세요.</span>
                </div>
                <Link
                  to="/login"
                  className={buttonVariants({ variant: 'default', className: 'w-full' })}
                >
                  로그인 화면으로 이동
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-token">재설정 토큰</Label>
                  <Input
                    id="reset-token"
                    type="text"
                    autoComplete="one-time-code"
                    spellCheck={false}
                    required
                    placeholder="이메일로 전달받은 토큰 붙여넣기"
                    aria-invalid={Boolean(errors.token)}
                    aria-describedby={errors.token ? 'reset-token-error' : 'reset-token-hint'}
                    {...register('token')}
                  />
                  {queryToken && !errors.token && (
                    <p id="reset-token-hint" className="text-xs text-caption">
                      재설정 링크의 토큰이 자동으로 입력되었습니다.
                    </p>
                  )}
                  {errors.token && (
                    <p
                      id="reset-token-error"
                      className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{errors.token.message}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-new-password">새 비밀번호</Label>
                  <div className="relative">
                    <Input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      required
                      minLength={8}
                      maxLength={100}
                      placeholder="공백 없이 8~100자 입력"
                      className="pr-12"
                      aria-invalid={Boolean(errors.newPassword)}
                      aria-describedby={
                        errors.newPassword ? 'reset-new-password-error' : 'reset-new-password-hint'
                      }
                      {...register('newPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? '새 비밀번호 숨기기' : '새 비밀번호 표시'}
                      aria-pressed={showNewPassword}
                      className="absolute inset-y-0 right-0 flex min-w-12 cursor-pointer items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p id="reset-new-password-hint" className="text-xs text-caption">
                    공백 없이 8~100자 이내로 입력해 주세요. 붙여넣기도 사용할 수 있습니다.
                  </p>
                  {errors.newPassword && (
                    <p
                      id="reset-new-password-error"
                      className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{errors.newPassword.message}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-confirm-password">새 비밀번호 확인</Label>
                  <div className="relative">
                    <Input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="done"
                      required
                      minLength={8}
                      maxLength={100}
                      placeholder="새 비밀번호를 한 번 더 입력"
                      className="pr-12"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={
                        errors.confirmPassword ? 'reset-confirm-password-error' : undefined
                      }
                      {...register('confirmPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? '새 비밀번호 확인 숨기기' : '새 비밀번호 확인 표시'
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute inset-y-0 right-0 flex min-w-12 cursor-pointer items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p
                      id="reset-confirm-password-error"
                      className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{errors.confirmPassword.message}</span>
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  {isSubmitting ? '변경 중...' : '새 비밀번호로 변경'}
                </Button>
              </form>
            )}

            <p className="text-center text-sm text-muted-foreground">
              <Link
                to="/login"
                className="rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                로그인으로 돌아가기
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
