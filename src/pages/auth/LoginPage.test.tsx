import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as userService from '@/services/user.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { LoginPage } from './LoginPage';

function renderLoginPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>홈 대시보드</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('LoginPage 폼 검증 및 로그인 연동', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('No session'));
  });

  it('잘못된 이메일 또는 빈 비밀번호 제출 시 유효성 오류를 표시하고 비밀번호 찾기 링크가 터치 영역 확장을 지원한다', async () => {
    renderLoginPage();

    const forgotLink = screen.getByRole('link', { name: '비밀번호 찾기' });
    expect(forgotLink).toHaveAttribute('href', '/forgot-password');
    expect(forgotLink).toHaveClass('touch-target-expand');

    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => {
      expect(screen.getByText('올바른 이메일 형식을 입력해 주세요.')).toBeInTheDocument();
      expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeInTheDocument();
    });
  });

  it('로그인 성공 시 defaultProfileId를 활성화하고 홈으로 이동한다', async () => {
    const loginSpy = vi.spyOn(authService, 'login').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      defaultProfileId: 10,
      accessToken: 'jwt-access-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@yakieum.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });

    renderLoginPage();

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'user@yakieum.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => {
      expect(screen.getByText('홈 대시보드')).toBeInTheDocument();
    });

    expect(loginSpy).toHaveBeenCalledWith({
      email: 'user@yakieum.com',
      password: 'Password123!',
    });
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('10');
  });

  it('인증 실패 시 표준 에러 코드에 맞는 사용자 메시지를 표시한다', async () => {
    vi.spyOn(authService, 'login').mockRejectedValueOnce(
      new ApiError({
        status: 401,
        code: ErrorCode.AUTH_INVALID_CREDENTIALS,
        message: 'Bad credentials',
      }),
    );

    renderLoginPage();

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'user@yakieum.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'WrongPass!' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        '이메일 또는 비밀번호가 올바르지 않습니다.',
      );
    });
  });

  it('카카오·구글 간편로그인 버튼을 가시 텍스트 없는 원형 브랜드 아이콘 전용 버튼(aria-label·title 유지)으로 렌더링하고 클릭 시 OAuth 연동을 수행한다', () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('no session'));
    vi.stubEnv('VITE_KAKAO_CLIENT_ID', 'kakao-client-test');
    const assignMock = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        origin: 'http://localhost:5173',
        assign: assignMock,
      },
    });

    try {
      render(
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>,
      );

      const kakaoButton = screen.getByRole('button', { name: '카카오로 시작하기' });
      const googleButton = screen.getByRole('button', { name: 'Google로 시작하기' });

      expect(kakaoButton.textContent).toBe('');
      expect(googleButton.textContent).toBe('');
      expect(kakaoButton).toHaveAttribute('aria-label', '카카오로 시작하기');
      expect(kakaoButton).toHaveAttribute('title', '카카오로 시작하기');
      expect(googleButton).toHaveAttribute('aria-label', 'Google로 시작하기');
      expect(googleButton).toHaveAttribute('title', 'Google로 시작하기');

      const kakaoIcon = kakaoButton.querySelector('[data-brand-icon="kakao"]');
      const googleIcon = googleButton.querySelector('[data-brand-icon="google"]');
      expect(kakaoIcon).not.toBeNull();
      expect(googleIcon).not.toBeNull();
      expect(kakaoIcon).toHaveClass('h-14', 'w-14');
      expect(googleIcon).toHaveClass('h-14', 'w-14');

      fireEvent.click(kakaoButton);
      expect(assignMock).toHaveBeenCalledWith(
        expect.stringContaining('https://kauth.kakao.com/oauth/authorize?'),
      );
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
      vi.unstubAllEnvs();
    }
  });

  it('OAuth 클라이언트 ID의 공백을 제거해 연동하고, .env.example 플레이스홀더나 공백 값은 미설정 오류로 차단한다', () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('no session'));
    const assignMock = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        origin: 'https://yakieum.ttagyulab.com',
        assign: assignMock,
      },
    });

    try {
      vi.stubEnv('VITE_KAKAO_CLIENT_ID', '  your_kakao_rest_api_key  ');
      vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'your_google_client_id');

      renderLoginPage();

      fireEvent.click(screen.getByRole('button', { name: '카카오로 시작하기' }));
      expect(assignMock).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        '소셜 로그인 설정(VITE_KAKAO_CLIENT_ID)이 구성되지 않았습니다.',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Google로 시작하기' }));
      expect(assignMock).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        '소셜 로그인 설정(VITE_GOOGLE_CLIENT_ID)이 구성되지 않았습니다.',
      );

      vi.stubEnv('VITE_KAKAO_CLIENT_ID', '   ');
      fireEvent.click(screen.getByRole('button', { name: '카카오로 시작하기' }));
      expect(assignMock).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        '소셜 로그인 설정(VITE_KAKAO_CLIENT_ID)이 구성되지 않았습니다.',
      );

      vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '  google-prod-client-id  ');
      fireEvent.click(screen.getByRole('button', { name: 'Google로 시작하기' }));
      expect(assignMock).toHaveBeenCalledTimes(1);
      const assignedUrl = new URL(assignMock.mock.calls[0][0] as string);
      expect(assignedUrl.origin + assignedUrl.pathname).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth',
      );
      expect(assignedUrl.searchParams.get('client_id')).toBe('google-prod-client-id');
      expect(assignedUrl.searchParams.get('redirect_uri')).toBe(
        'https://yakieum.ttagyulab.com/auth/callback/google',
      );
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
      vi.unstubAllEnvs();
    }
  });
});
