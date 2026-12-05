import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, FileText, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout';
import { LegalDocumentDialog } from '@/components/legal/LegalDocumentDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  LEGAL_DOCUMENTS,
  SIGNUP_LEGAL_DOCUMENT_ORDER,
  type LegalDocumentId,
} from '@/data/legal-documents';
import { useAuth } from '@/lib/auth';
import { markSafetyOnboardingPending } from '@/lib/safety-onboarding';
import * as authService from '@/services/auth.service';
import { getLocalDateString } from '@/services/intake.service';
import { Gender } from '@/types/enums';
import { ApiError, ErrorCode, getErrorMessage } from '@/types/error-codes';

const signupSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, '이메일을 입력해 주세요.')
      .email('올바른 이메일 형식을 입력해 주세요.'),
    password: z
      .string()
      .min(8, '비밀번호는 8자 이상이어야 합니다.')
      .max(64, '비밀번호는 64자 이하로 입력해 주세요.'),
    confirmPassword: z.string().min(1, '비밀번호 확인을 입력해 주세요.'),
    name: z
      .string()
      .trim()
      .min(1, '이름을 입력해 주세요.')
      .max(100, '이름은 100자 이하로 입력해 주세요.'),
    birthDate: z.string().optional(),
    gender: z.union([z.enum([Gender.MALE, Gender.FEMALE, Gender.OTHER]), z.literal('')]).optional(),
    agreeTerms: z.boolean().refine((value) => value, '서비스 이용약관에 동의해 주세요.'),
    agreePrivacy: z.boolean().refine((value) => value, '개인정보 수집 및 이용에 동의해 주세요.'),
    agreeHealthData: z
      .boolean()
      .refine((value) => value, '건강·복약 민감정보 수집 및 이용에 동의해 주세요.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: '비밀번호가 일치하지 않습니다.',
  });

type SignupFormValues = z.infer<typeof signupSchema>;

const LEGAL_FIELD_MAP: Record<
  LegalDocumentId,
  'agreeTerms' | 'agreePrivacy' | 'agreeHealthData'
> = {
  terms: 'agreeTerms',
  privacy: 'agreePrivacy',
  healthData: 'agreeHealthData',
};

function formatCountdown(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
}

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [viewingLegalDoc, setViewingLegalDoc] = useState<LegalDocumentId | null>(null);

  const [codeSentEmail, setCodeSentEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [codeExpiresSeconds, setCodeExpiresSeconds] = useState(0);
  const [codeInvalidated, setCodeInvalidated] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isConfirmingCode, setIsConfirmingCode] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [isDuplicateEmailError, setIsDuplicateEmailError] = useState(false);
  const [otpFocusSeq, setOtpFocusSeq] = useState(0);

  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    control,
    handleSubmit,
    trigger,
    getValues,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      name: '',
      birthDate: '',
      gender: '',
      agreeTerms: false,
      agreePrivacy: false,
      agreeHealthData: false,
    },
  });

  const watchedPassword = useWatch({ control, name: 'password' });
  const watchedConfirmPassword = useWatch({ control, name: 'confirmPassword' });
  const watchedAgreeTerms = useWatch({ control, name: 'agreeTerms' });
  const watchedAgreePrivacy = useWatch({ control, name: 'agreePrivacy' });
  const watchedAgreeHealthData = useWatch({ control, name: 'agreeHealthData' });

  const allLegalAgreed = Boolean(
    watchedAgreeTerms && watchedAgreePrivacy && watchedAgreeHealthData,
  );
  const someLegalAgreed = Boolean(
    watchedAgreeTerms || watchedAgreePrivacy || watchedAgreeHealthData,
  );

  const isPasswordMatch =
    Boolean(watchedPassword) &&
    watchedPassword.length >= 8 &&
    Boolean(watchedConfirmPassword) &&
    watchedPassword === watchedConfirmPassword &&
    !errors.password &&
    !errors.confirmPassword;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someLegalAgreed && !allLegalAgreed;
    }
  }, [someLegalAgreed, allLegalAgreed]);

  const isEmailVerified = Boolean(verificationToken && verifiedEmail);
  const showOtpStep = Boolean(codeSentEmail && !isEmailVerified);
  const isCodeExpired = showOtpStep && !codeInvalidated && codeExpiresSeconds <= 0;
  const hasCooldown = cooldownSeconds > 0;
  const isCodeCountdownActive = showOtpStep && !codeInvalidated && codeExpiresSeconds > 0;

  useEffect(() => {
    if (!hasCooldown) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasCooldown]);

  useEffect(() => {
    if (!isCodeCountdownActive) {
      return;
    }
    const timer = window.setInterval(() => {
      setCodeExpiresSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCodeCountdownActive]);

  useEffect(() => {
    if (otpFocusSeq > 0 && showOtpStep) {
      otpInputRef.current?.focus();
    }
  }, [otpFocusSeq, showOtpStep]);

  const resetEmailVerificationState = () => {
    setCodeSentEmail(null);
    setOtpCode('');
    setVerificationToken(null);
    setVerifiedEmail(null);
    setCooldownSeconds(0);
    setCodeExpiresSeconds(0);
    setCodeInvalidated(false);
    setVerificationStatus(null);
    setVerificationError(null);
    setIsDuplicateEmailError(false);
  };

  const emailField = register('email', {
    onChange: (event) => {
      const nextNormalized = String(event.target.value ?? '')
        .trim()
        .toLowerCase();
      setIsDuplicateEmailError(false);
      setVerificationError(null);
      if (codeSentEmail && nextNormalized !== codeSentEmail) {
        setCodeSentEmail(null);
        setOtpCode('');
        setCooldownSeconds(0);
        setCodeExpiresSeconds(0);
        setCodeInvalidated(false);
        setVerificationStatus(null);
      }
    },
  });

  const passwordField = register('password', {
    onChange: () => {
      if (getValues('confirmPassword')) {
        void trigger('confirmPassword');
      }
    },
  });

  const handleToggleAllLegal = (checked: boolean) => {
    setValue('agreeTerms', checked, { shouldValidate: true, shouldDirty: true });
    setValue('agreePrivacy', checked, { shouldValidate: true, shouldDirty: true });
    setValue('agreeHealthData', checked, { shouldValidate: true, shouldDirty: true });
  };

  const handleAgreeFromDialog = (docId: LegalDocumentId) => {
    setValue(LEGAL_FIELD_MAP[docId], true, { shouldValidate: true, shouldDirty: true });
  };

  const isLegalDocAgreed = (docId: LegalDocumentId | null): boolean => {
    if (docId === 'terms') return Boolean(watchedAgreeTerms);
    if (docId === 'privacy') return Boolean(watchedAgreePrivacy);
    if (docId === 'healthData') return Boolean(watchedAgreeHealthData);
    return false;
  };

  const handleSendVerificationCode = async () => {
    if (isSendingCode || isEmailVerified || cooldownSeconds > 0) {
      return;
    }
    setServerError(null);
    setVerificationError(null);
    setVerificationStatus(null);
    setIsDuplicateEmailError(false);

    const isEmailValid = await trigger('email');
    if (!isEmailValid) {
      setFocus('email');
      return;
    }

    const rawEmail = getValues('email').trim();
    setIsSendingCode(true);
    try {
      const response = await authService.requestSignupEmailVerification(rawEmail);
      const normalizedEmail = (response.email || rawEmail).trim().toLowerCase();
      setCodeSentEmail(normalizedEmail);
      setOtpCode('');
      setCodeInvalidated(false);
      setCooldownSeconds(Math.max(0, Math.floor(response.resendCooldownSeconds ?? 60)));
      setCodeExpiresSeconds(Math.max(0, Math.floor(response.expiresInSeconds ?? 300)));
      setVerificationStatus('입력하신 이메일로 6자리 인증코드를 발송했습니다.');
      setOtpFocusSeq((prev) => prev + 1);
    } catch (error) {
      if (error instanceof ApiError && error.code === ErrorCode.USER_EMAIL_DUPLICATED) {
        setIsDuplicateEmailError(true);
        setVerificationError('이미 가입된 이메일입니다.');
      } else if (error instanceof ApiError && error.code === ErrorCode.AUTH_EMAIL_SEND_FAILED) {
        setVerificationError(getErrorMessage(error));
      } else {
        setVerificationError(
          getErrorMessage(error, '인증코드 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.'),
        );
      }
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleConfirmVerificationCode = async () => {
    if (isConfirmingCode || !codeSentEmail || isEmailVerified) {
      return;
    }
    if (codeInvalidated) {
      setVerificationError('기존 인증코드가 폐기되었습니다. 인증코드를 다시 발송해 주세요.');
      return;
    }
    if (codeExpiresSeconds <= 0) {
      setVerificationError('인증코드 유효시간이 만료되었습니다. 인증코드를 다시 발송해 주세요.');
      return;
    }

    const cleanedCode = otpCode.replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setVerificationError('6자리 숫자 인증코드를 입력해 주세요.');
      otpInputRef.current?.focus();
      return;
    }

    setServerError(null);
    setVerificationError(null);
    setIsConfirmingCode(true);
    try {
      const response = await authService.confirmSignupEmailVerification({
        email: getValues('email').trim(),
        code: cleanedCode,
      });
      setVerificationToken(response.verificationToken);
      setVerifiedEmail((response.email || codeSentEmail).trim().toLowerCase());
      setOtpCode('');
      setCooldownSeconds(0);
      setCodeExpiresSeconds(0);
      setCodeInvalidated(false);
      setVerificationError(null);
      setVerificationStatus('이메일 인증이 완료되었습니다. 나머지 정보를 입력해 가입을 완료해 주세요.');
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === ErrorCode.AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED
      ) {
        setOtpCode('');
        setCodeInvalidated(true);
        setCodeExpiresSeconds(0);
        setVerificationStatus(null);
        setVerificationError(getErrorMessage(error));
      } else {
        setVerificationError(getErrorMessage(error, '인증코드 확인에 실패했습니다.'));
      }
    } finally {
      setIsConfirmingCode(false);
    }
  };

  const handleChangeEmail = () => {
    resetEmailVerificationState();
    setServerError(null);
    setFocus('email');
  };

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    if (!verificationToken) {
      setServerError('회원가입을 완료하려면 먼저 이메일 인증을 완료해 주세요.');
      return;
    }

    try {
      const result = await signup({
        email: values.email,
        password: values.password,
        name: values.name,
        birthDate: values.birthDate ? values.birthDate : undefined,
        gender: values.gender ? values.gender : undefined,
        emailVerificationToken: verificationToken,
      });
      markSafetyOnboardingPending(result?.defaultProfileId, result?.userId);
      navigate('/', { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.code === ErrorCode.AUTH_EMAIL_VERIFICATION_INVALID) {
        resetEmailVerificationState();
        setServerError(
          '이메일 인증이 만료되었거나 유효하지 않습니다. 이메일 인증코드를 다시 발송해 인증을 완료해 주세요.',
        );
        setFocus('email');
      } else if (error instanceof ApiError && error.code === ErrorCode.USER_EMAIL_DUPLICATED) {
        setIsDuplicateEmailError(true);
        setServerError('이미 가입된 이메일입니다.');
      } else {
        setServerError(getErrorMessage(error, '회원가입에 실패했습니다.'));
      }
    }
  };

  const sendButtonLabel = isSendingCode
    ? '발송 중...'
    : cooldownSeconds > 0
      ? `재발송 (${cooldownSeconds}초)`
      : codeSentEmail
        ? '재발송'
        : '인증코드 발송';

  const otpDescribedBy = [
    'signup-otp-hint',
    verificationError ? 'signup-otp-error' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <AuthSplitLayout
      title="약이음 회원가입"
      subtitle="이메일 인증 후 가입하면 본인 기본 프로필이 자동으로 생성됩니다."
      asideHeadline={'가족의 복약을\n하나로 잇는 시작'}
      asideDescription="복잡한 앱 설치 없이 이메일 인증만으로 계정을 만들고, 내 약과 가족의 복약 일정을 안전하게 기록하세요."
    >
      <Card>
        <CardHeader>
          <CardTitle>계정 정보 입력</CardTitle>
          <CardDescription>
            이메일 6자리 인증을 완료한 뒤 필수 항목과 약관 동의를 확인해 계정을 생성하세요.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-4 py-3 text-sm font-medium text-missed-fg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1.5 break-words">
                <p>{serverError}</p>
                {isDuplicateEmailError && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                    <Link
                      to="/login"
                      className="touch-target-expand inline-flex items-center rounded underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      로그인
                    </Link>
                    <Link
                      to="/forgot-password"
                      className="touch-target-expand inline-flex items-center rounded underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      비밀번호 찾기
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="signup-email">이메일</Label>
                {isEmailVerified && (
                  <Badge variant="taken" className="gap-1 px-2.5 py-0.5 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    이메일 인증 완료
                  </Badge>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <Input
                  id="signup-email"
                  type="email"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="user@yakieum.com"
                  readOnly={isEmailVerified}
                  className={
                    isEmailVerified
                      ? 'min-w-0 flex-1 bg-subtle text-muted-foreground'
                      : 'min-w-0 flex-1'
                  }
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'signup-email-error' : undefined}
                  {...emailField}
                />

                {isEmailVerified ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleChangeEmail}
                    className="min-h-12 shrink-0 whitespace-nowrap"
                  >
                    이메일 변경
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isSendingCode || cooldownSeconds > 0}
                    aria-busy={isSendingCode}
                    onClick={() => void handleSendVerificationCode()}
                    className="min-h-12 shrink-0 whitespace-nowrap"
                  >
                    <Mail className="h-4 w-4 text-icon-on-sage" aria-hidden="true" />
                    {sendButtonLabel}
                  </Button>
                )}
              </div>

              {errors.email && (
                <p
                  id="signup-email-error"
                  className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errors.email.message}</span>
                </p>
              )}

              {verificationStatus && !verificationError && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-xl border border-taken-border bg-taken-bg px-3.5 py-2.5 text-xs font-medium text-taken-fg lg:text-sm"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words">{verificationStatus}</span>
                </div>
              )}

              {verificationError && !showOtpStep && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-missed-border bg-missed-bg px-3.5 py-2.5 text-xs font-medium text-missed-fg lg:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-1.5 break-words">
                    <p>{verificationError}</p>
                    {isDuplicateEmailError && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                        <Link
                          to="/login"
                          className="touch-target-expand inline-flex items-center rounded underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          로그인
                        </Link>
                        <Link
                          to="/forgot-password"
                          className="touch-target-expand inline-flex items-center rounded underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          비밀번호 찾기
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {showOtpStep && (
                <div className="space-y-2 rounded-xl border border-border-subtle bg-subtle/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Label htmlFor="signup-otp-code">이메일 인증코드 (6자리)</Label>
                    <span
                      data-testid="signup-otp-timer"
                      className={
                        isCodeExpired || codeInvalidated
                          ? 'text-xs font-semibold tabular-nums text-missed-fg lg:text-sm'
                          : 'text-xs font-semibold tabular-nums text-primary lg:text-sm'
                      }
                    >
                      {codeInvalidated
                        ? '코드 폐기됨'
                        : isCodeExpired
                          ? '유효시간 만료 (00:00)'
                          : `남은 시간 ${formatCountdown(codeExpiresSeconds)}`}
                    </span>
                  </div>

                  <p id="signup-otp-hint" className="text-xs text-muted-foreground break-words lg:text-sm">
                    메일로 받은 6자리 숫자를 입력한 뒤 인증 확인을 누르세요. (최대 5회 시도)
                  </p>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                    <Input
                      ref={otpInputRef}
                      id="signup-otp-code"
                      name="otpCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      pattern="[0-9]{6}"
                      spellCheck={false}
                      enterKeyHint="done"
                      placeholder="000000"
                      value={otpCode}
                      disabled={isConfirmingCode || codeInvalidated || isCodeExpired}
                      aria-invalid={Boolean(verificationError)}
                      aria-describedby={otpDescribedBy}
                      className="min-w-0 flex-1 font-mono text-base tracking-[0.25em] tabular-nums"
                      onChange={(event) => {
                        const digitsOnly = event.target.value.replace(/\D/g, '').slice(0, 6);
                        setOtpCode(digitsOnly);
                        if (verificationError) {
                          setVerificationError(null);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          if (
                            event.nativeEvent.isComposing ||
                            event.keyCode === 229 ||
                            event.nativeEvent.keyCode === 229
                          ) {
                            return;
                          }
                          void handleConfirmVerificationCode();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      disabled={
                        isConfirmingCode ||
                        codeInvalidated ||
                        isCodeExpired ||
                        otpCode.length !== 6
                      }
                      aria-busy={isConfirmingCode}
                      onClick={() => void handleConfirmVerificationCode()}
                      className="min-h-12 shrink-0 whitespace-nowrap"
                    >
                      {isConfirmingCode ? '확인 중...' : '인증 확인'}
                    </Button>
                  </div>

                  {isCodeExpired && !verificationError && (
                    <p role="alert" className="text-xs font-medium text-missed-fg lg:text-sm">
                      인증코드 유효시간이 만료되었습니다. 인증코드를 다시 발송해 주세요.
                    </p>
                  )}

                  {verificationError && (
                    <p
                      id="signup-otp-error"
                      role="alert"
                      className="flex items-start gap-1.5 text-xs font-medium text-missed-fg lg:text-sm"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 break-words">{verificationError}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-password">비밀번호</Label>
              <p id="signup-password-hint" className="text-xs text-caption lg:text-sm">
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
                  {...passwordField}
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
              <Label htmlFor="signup-password-confirm">비밀번호 확인</Label>
              <div className="relative">
                <Input
                  id="signup-password-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="next"
                  placeholder="비밀번호를 한 번 더 입력"
                  className="pr-12"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword
                      ? 'signup-password-confirm-error'
                      : isPasswordMatch
                        ? 'signup-password-confirm-match'
                        : undefined
                  }
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? '비밀번호 확인 숨기기' : '비밀번호 확인 표시'}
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
                  id="signup-password-confirm-error"
                  className="flex items-center gap-1.5 text-sm font-medium text-missed-fg"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errors.confirmPassword.message}</span>
                </p>
              )}
              {isPasswordMatch && (
                <p
                  id="signup-password-confirm-match"
                  className="flex items-center gap-1.5 text-sm font-medium text-taken-fg"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>비밀번호가 일치합니다.</span>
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

            {/* 약관 및 개인정보 처리 동의 */}
            <fieldset className="space-y-3 rounded-xl border border-border-subtle bg-subtle/45 p-4">
              <legend className="px-1 text-sm font-bold text-foreground lg:text-[0.9375rem]">
                약관 및 개인정보 처리 동의
              </legend>

              <label
                htmlFor="signup-agree-all"
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-2.5 transition-colors hover:bg-subtle"
              >
                <input
                  ref={selectAllCheckboxRef}
                  id="signup-agree-all"
                  type="checkbox"
                  checked={allLegalAgreed}
                  onChange={(event) => handleToggleAllLegal(event.target.checked)}
                  className="h-5 w-5 shrink-0 cursor-pointer"
                />
                <span className="min-w-0 flex-1 text-sm font-bold text-foreground lg:text-base">
                  필수 약관 전체 동의
                </span>
              </label>

              <div className="space-y-2 pt-0.5">
                {SIGNUP_LEGAL_DOCUMENT_ORDER.map((docId) => {
                  const doc = LEGAL_DOCUMENTS[docId];
                  const fieldName = LEGAL_FIELD_MAP[docId];
                  const fieldError = errors[fieldName];
                  const inputId = `signup-legal-${docId}`;
                  const errorId = `signup-legal-${docId}-error`;

                  return (
                    <div key={docId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={inputId}
                          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1 text-sm text-foreground lg:text-[0.9375rem]"
                        >
                          <input
                            id={inputId}
                            type="checkbox"
                            aria-invalid={Boolean(fieldError)}
                            aria-describedby={fieldError ? errorId : undefined}
                            className="h-5 w-5 shrink-0 cursor-pointer"
                            {...register(fieldName)}
                          />
                          <span className="min-w-0 flex-1 break-words">
                            <span className="mr-1 font-semibold text-primary">[필수]</span>
                            <span>{doc.shortLabel}</span>
                          </span>
                        </label>

                        <button
                          type="button"
                          onClick={() => setViewingLegalDoc(docId)}
                          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-muted-foreground underline-offset-4 transition-colors hover:bg-surface hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:text-sm"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>내용 보기</span>
                          <span className="sr-only"> ({doc.shortLabel})</span>
                        </button>
                      </div>

                      {fieldError && (
                        <p
                          id={errorId}
                          className="flex items-center gap-1.5 pl-7 text-xs font-medium text-missed-fg lg:text-sm"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldError.message}</span>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting || !isEmailVerified}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? '가입 처리 중...' : '회원가입 완료'}
            </Button>
          </form>

          <p className="rounded-xl border border-border-subtle bg-subtle px-3.5 py-2.5 text-center text-xs text-muted-foreground break-words lg:text-sm">
            임신·수유 여부와 알레르기 정보는 가입 직후 맞춤 안전 설정에서 등록할 수 있습니다.
          </p>

          <p className="text-center text-sm text-muted-foreground lg:text-base">
            이미 계정이 있으신가요?{' '}
            <Link
              to="/login"
              className="touch-target-expand inline-flex items-center rounded font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              로그인
            </Link>
          </p>
        </CardContent>
      </Card>

      <LegalDocumentDialog
        documentId={viewingLegalDoc}
        onOpenChange={(open) => {
          if (!open) {
            setViewingLegalDoc(null);
          }
        }}
        isAgreed={isLegalDocAgreed(viewingLegalDoc)}
        onAgree={handleAgreeFromDialog}
      />
    </AuthSplitLayout>
  );
}
