import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, Pill } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth';
import { markSafetyOnboardingPending } from '@/lib/safety-onboarding';
import { getLocalDateString } from '@/services/intake.service';
import { Gender } from '@/types/enums';
import { getErrorMessage } from '@/types/error-codes';

const signupSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, '이메일을 입력해 주세요.')
    .email('올바른 이메일 형식을 입력해 주세요.'),
  password: z
    .string()
    .min(8, '비밀번호는 8자 이상이어야 합니다.')
    .max(64, '비밀번호는 64자 이하로 입력해 주세요.'),
  name: z
    .string()
    .trim()
    .min(1, '이름을 입력해 주세요.')
    .max(100, '이름은 100자 이하로 입력해 주세요.'),
  birthDate: z.string().optional(),
  gender: z.union([z.enum([Gender.MALE, Gender.FEMALE, Gender.OTHER]), z.literal('')]).optional(),
});

type SignupFormValues = z.infer<typeof signupSchema>;

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
      name: '',
      birthDate: '',
      gender: '',
    },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    try {
      const result = await signup({
        email: values.email,
        password: values.password,
        name: values.name,
        birthDate: values.birthDate ? values.birthDate : undefined,
        gender: values.gender ? values.gender : undefined,
      });
      markSafetyOnboardingPending(result?.defaultProfileId, result?.userId);
      navigate('/', { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, '회원가입에 실패했습니다.'));
    }
  };

  return (
    <main className="safe-viewport-padding flex min-h-dvh flex-col items-center justify-center bg-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage text-icon-on-sage">
            <Pill className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">약이음 회원가입</h1>
          <p className="text-sm text-muted-foreground">
            가입 즉시 본인 기본 프로필이 자동으로 생성됩니다.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>계정 정보 입력</CardTitle>
            <CardDescription>필수 항목을 입력해 계정을 생성하세요.</CardDescription>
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
                <Label htmlFor="signup-email">이메일</Label>
                <Input
                  id="signup-email"
                  type="email"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="user@yakieum.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'signup-email-error' : undefined}
                  {...register('email')}
                />
                {errors.email && (
                  <p
                    id="signup-email-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.email.message}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-password">비밀번호</Label>
                <p id="signup-password-hint" className="text-xs text-caption">
                  8~64자 (영문, 숫자, 특수문자 조합 권장)
                </p>
                <div className="relative">
                  <Input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    enterKeyHint="next"
                    placeholder="비밀번호 입력"
                    className="pr-12"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={
                      errors.password
                        ? 'signup-password-hint signup-password-error'
                        : 'signup-password-hint'
                    }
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
                    id="signup-password-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.password.message}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-name">이름</Label>
                <Input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  placeholder="홍길동"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'signup-name-error' : undefined}
                  {...register('name')}
                />
                {errors.name && (
                  <p
                    id="signup-name-error"
                    className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errors.name.message}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="signup-birthdate">생년월일 (선택)</Label>
                  <Controller
                    control={control}
                    name="birthDate"
                    render={({ field }) => (
                      <DatePicker
                        id="signup-birthdate"
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        maxDate={getLocalDateString()}
                        allowClear
                        placeholder="생년월일 선택"
                      />
                    )}
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="signup-gender">성별 (선택)</Label>
                  <select
                    id="signup-gender"
                    className="flex min-h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                    {...register('gender')}
                  >
                    <option value="">선택 안 함</option>
                    <option value={Gender.MALE}>남성</option>
                    <option value={Gender.FEMALE}>여성</option>
                    <option value={Gender.OTHER}>기타</option>
                  </select>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? '가입 처리 중...' : '회원가입 완료'}
              </Button>
            </form>

            <p className="rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-center text-xs text-muted-foreground break-words">
              임신·수유 여부와 알레르기 정보는 가입 직후 맞춤 안전 설정에서 등록할 수 있습니다.
            </p>

            <p className="text-center text-sm text-muted-foreground">
              이미 계정이 있으신가요?{' '}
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
