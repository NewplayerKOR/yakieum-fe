import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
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

  it('잘못된 이메일 또는 빈 비밀번호 제출 시 유효성 오류를 표시한다', async () => {
    renderLoginPage();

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
      email: 'user@phillog.com',
      name: '홍길동',
      defaultProfileId: 10,
      accessToken: 'jwt-access-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@phillog.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });

    renderLoginPage();

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'user@phillog.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => {
      expect(screen.getByText('홈 대시보드')).toBeInTheDocument();
    });

    expect(loginSpy).toHaveBeenCalledWith({
      email: 'user@phillog.com',
      password: 'Password123!',
    });
    expect(localStorage.getItem('phill-log-active-profile-id')).toBe('10');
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
      target: { value: 'user@phillog.com' },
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

  it('카카오·구글 간편로그인 버튼에 브랜드 아이콘을 렌더링한다', () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('no session'));

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const kakaoButton = screen.getByRole('button', { name: '카카오로 시작하기' });
    const googleButton = screen.getByRole('button', { name: 'Google로 시작하기' });

    expect(kakaoButton.querySelector('[data-brand-icon="kakao"]')).not.toBeNull();
    expect(googleButton.querySelector('[data-brand-icon="google"]')).not.toBeNull();
  });
});
