import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { SignupPage } from './SignupPage';

function renderSignupPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/login" element={<div>로그인 화면</div>} />
          <Route path="/forgot-password" element={<div>비밀번호 찾기 화면</div>} />
          <Route path="/" element={<div>가입 후 홈</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('SignupPage 2단계 이메일 OTP 선인증 및 회원가입 연동', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('No session'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('이메일 인증 완료 전에는 회원가입 버튼을 비활성화하고, 2단계 인증 완료 후 emailVerificationToken을 포함해 가입한다', async () => {
    const requestOtpSpy = vi
      .spyOn(authService, 'requestSignupEmailVerification')
      .mockResolvedValueOnce({
        email: 'new@yakieum.com',
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      });
    const confirmOtpSpy = vi
      .spyOn(authService, 'confirmSignupEmailVerification')
      .mockResolvedValueOnce({
        email: 'new@yakieum.com',
        verificationToken: 'verify-token-abc',
        expiresInSeconds: 900,
      });
    const signupSpy = vi.spyOn(authService, 'signup').mockResolvedValueOnce({
      userId: 2,
      email: 'new@yakieum.com',
      name: '김약이음',
      defaultProfileId: 21,
      accessToken: 'jwt-signup-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 2,
      email: 'new@yakieum.com',
      name: '김약이음',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-27T09:00:00+09:00',
    });

    renderSignupPage();

    expect(
      screen.getByText(
        '임신·수유 여부와 알레르기 정보는 가입 직후 맞춤 안전 설정에서 등록할 수 있습니다.',
      ),
    ).toBeInTheDocument();

    const submitButton = screen.getByRole('button', { name: '회원가입 완료' });
    expect(submitButton).toBeDisabled();

    const emailInput = screen.getByLabelText('이메일');
    fireEvent.change(emailInput, { target: { value: 'new@yakieum.com' } });
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));

    await waitFor(() => {
      expect(requestOtpSpy).toHaveBeenCalledWith('new@yakieum.com');
    });

    const otpInput = await screen.findByLabelText('이메일 인증코드 (6자리)');
    expect(otpInput).toHaveAttribute('type', 'text');
    expect(otpInput).toHaveAttribute('inputmode', 'numeric');
    expect(otpInput).toHaveAttribute('autocomplete', 'one-time-code');
    expect(otpInput).toHaveAttribute('maxlength', '6');
    expect(otpInput).toHaveAttribute('pattern', '[0-9]{6}');
    expect(screen.getByTestId('signup-otp-timer')).toHaveTextContent('남은 시간 05:00');
    expect(screen.getByRole('button', { name: '재발송 (60초)' })).toBeDisabled();

    // 비숫자 문자가 자동 제거되고 6자리로 제한된다
    fireEvent.change(otpInput, { target: { value: '48a2-91399' } });
    expect(otpInput).toHaveValue('482913');

    // IME 조합 중 Enter(keyCode 229)는 무시하고, 일반 Enter로 인증 확인 실행
    fireEvent.keyDown(otpInput, { key: 'Enter', keyCode: 229 });
    expect(confirmOtpSpy).not.toHaveBeenCalled();

    fireEvent.keyDown(otpInput, { key: 'Enter', keyCode: 13 });
    await waitFor(() => {
      expect(confirmOtpSpy).toHaveBeenCalledWith({
        email: 'new@yakieum.com',
        code: '482913',
      });
    });

    expect(await screen.findByText('이메일 인증 완료')).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: '이메일 변경' })).toBeInTheDocument();
    expect(submitButton).not.toBeDisabled();

    // 비밀번호 8자 미만 검증 확인 후 정상 가입 제출
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '김약이음' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('비밀번호는 8자 이상이어야 합니다.')).toBeInTheDocument();
    });
    expect(signupSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'Password123!' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('가입 후 홈')).toBeInTheDocument();
    });

    expect(signupSpy).toHaveBeenCalledWith({
      email: 'new@yakieum.com',
      password: 'Password123!',
      name: '김약이음',
      birthDate: undefined,
      gender: undefined,
      emailVerificationToken: 'verify-token-abc',
    });
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('21');
    expect(localStorage.getItem('yakieum-safety-onboarding-pending-profile:21')).toBe('1');
  });

  it('409 USER_EMAIL_DUPLICATED 수신 시 이미 가입된 이메일 안내와 로그인·비밀번호 찾기 링크를 노출한다', async () => {
    vi.spyOn(authService, 'requestSignupEmailVerification').mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: ErrorCode.USER_EMAIL_DUPLICATED,
        message: 'duplicated',
      }),
    );

    renderSignupPage();

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'existing@yakieum.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('이미 가입된 이메일입니다.');
    expect(screen.queryByLabelText('이메일 인증코드 (6자리)')).not.toBeInTheDocument();

    const loginLinks = screen.getAllByRole('link', { name: '로그인' });
    expect(loginLinks.some((link) => link.getAttribute('href') === '/login')).toBe(true);
    const forgotLink = screen.getByRole('link', { name: '비밀번호 찾기' });
    expect(forgotLink).toHaveAttribute('href', '/forgot-password');
  });

  it('502 AUTH_EMAIL_SEND_FAILED는 쿨다운을 시작하지 않고, 429 쿨다운 및 5회 오입력 폐기 오류를 처리한다', async () => {
    const requestSpy = vi
      .spyOn(authService, 'requestSignupEmailVerification')
      .mockRejectedValueOnce(
        new ApiError({
          status: 502,
          code: ErrorCode.AUTH_EMAIL_SEND_FAILED,
          message: 'smtp error',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({
          status: 429,
          code: ErrorCode.AUTH_EMAIL_VERIFICATION_COOLDOWN,
          message: 'cooldown',
        }),
      )
      .mockResolvedValueOnce({
        email: 'retry@yakieum.com',
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      });

    vi.spyOn(authService, 'confirmSignupEmailVerification').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: ErrorCode.AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED,
        message: 'attempts exceeded',
      }),
    );

    renderSignupPage();

    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'retry@yakieum.com' } });

    // 1. 502 발송 실패 -> 쿨다운 미시작(버튼 활성 유지)
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '인증 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.',
    );
    expect(screen.getByRole('button', { name: '인증코드 발송' })).not.toBeDisabled();

    // 2. 429 AUTH_EMAIL_VERIFICATION_COOLDOWN 도메인 메시지 표시
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '인증코드 재발송 대기 시간 중이거나 일일 발송 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.',
    );

    // 3. 발송 성공 후 5회 오입력 폐기 시 재발송 유도 및 확인 버튼 비활성화
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));
    const otpInput = await screen.findByLabelText('이메일 인증코드 (6자리)');
    fireEvent.change(otpInput, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: '인증 확인' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '이메일 인증코드 입력 허용 횟수(5회)를 초과했습니다. 인증코드를 다시 요청해 주세요.',
    );
    expect(screen.getByTestId('signup-otp-timer')).toHaveTextContent('코드 폐기됨');
    expect(otpInput).toBeDisabled();
    expect(screen.getByRole('button', { name: '인증 확인' })).toBeDisabled();
    expect(requestSpy).toHaveBeenCalledTimes(3);
  });

  it('이메일 변경 시 인증 상태·토큰을 초기화하고, 최종 제출 시 토큰 만료(400 AUTH_EMAIL_VERIFICATION_INVALID)면 이메일 잠금을 자동 해제한다', async () => {
    vi.spyOn(authService, 'requestSignupEmailVerification').mockResolvedValue({
      email: 'verify@yakieum.com',
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    });
    vi.spyOn(authService, 'confirmSignupEmailVerification').mockResolvedValue({
      email: 'verify@yakieum.com',
      verificationToken: 'expired-token-1',
      expiresInSeconds: 900,
    });
    vi.spyOn(authService, 'signup').mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: ErrorCode.AUTH_EMAIL_VERIFICATION_INVALID,
        message: 'token expired',
      }),
    );

    renderSignupPage();

    const emailInput = screen.getByLabelText('이메일');
    fireEvent.change(emailInput, { target: { value: 'verify@yakieum.com' } });
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));

    const otpInput = await screen.findByLabelText('이메일 인증코드 (6자리)');
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '인증 확인' }));

    expect(await screen.findByText('이메일 인증 완료')).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('readonly');

    // 이메일 변경 클릭 시 인증 상태·잠금 초기화
    fireEvent.click(screen.getByRole('button', { name: '이메일 변경' }));
    expect(screen.queryByText('이메일 인증 완료')).not.toBeInTheDocument();
    expect(emailInput).not.toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: '회원가입 완료' })).toBeDisabled();

    // 다시 인증 완료 후 최종 제출 시 토큰 만료 400 수신 -> 자동 잠금 해제 및 재인증 안내
    fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));
    const otpInput2 = await screen.findByLabelText('이메일 인증코드 (6자리)');
    fireEvent.change(otpInput2, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '인증 확인' }));
    expect(await screen.findByText('이메일 인증 완료')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'Password123!' } });
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '홍길동' } });
    fireEvent.click(screen.getByRole('button', { name: '회원가입 완료' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /이메일 인증이 만료되었거나 유효하지 않습니다/,
    );
    expect(screen.queryByText('이메일 인증 완료')).not.toBeInTheDocument();
    expect(emailInput).not.toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: '회원가입 완료' })).toBeDisabled();
  });

  it('발송 후 60초 쿨다운과 5분 유효시간 타이머가 1초 단위로 감소한다', async () => {
    vi.useFakeTimers();
    vi.spyOn(authService, 'requestSignupEmailVerification').mockResolvedValueOnce({
      email: 'timer@yakieum.com',
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
    });

    renderSignupPage();

    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'timer@yakieum.com' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '인증코드 발송' }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('signup-otp-timer')).toHaveTextContent('남은 시간 05:00');
    expect(screen.getByRole('button', { name: '재발송 (60초)' })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('signup-otp-timer')).toHaveTextContent('남은 시간 04:59');
    expect(screen.getByRole('button', { name: '재발송 (59초)' })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(59_000);
    });
    expect(screen.getByTestId('signup-otp-timer')).toHaveTextContent('남은 시간 04:00');
    expect(screen.getByRole('button', { name: '재발송' })).not.toBeDisabled();
  });
});
