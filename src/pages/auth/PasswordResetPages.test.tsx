import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authService from '@/services/auth.service';
import { ApiError, ErrorCode, RATE_LIMIT_ERROR_CODE } from '@/types/error-codes';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { ResetPasswordPage } from './ResetPasswordPage';

describe('비밀번호 찾기(/forgot-password) 및 재설정(/reset-password) 플로우', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('/forgot-password에서 autocomplete="username"·spellcheck="false"를 준수하고 계정 열거 방지 동일 안내 및 429 오류를 처리한다', async () => {
    const requestSpy = vi
      .spyOn(authService, 'requestPasswordReset')
      .mockRejectedValueOnce(
        new ApiError({
          status: 429,
          code: RATE_LIMIT_ERROR_CODE,
          message: 'Too Many Requests',
          retryAfterSeconds: 30,
        }),
      )
      .mockResolvedValueOnce(null);

    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<div>재설정 페이지</div>} />
          <Route path="/login" element={<div>로그인 페이지</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText('이메일');
    expect(emailInput).toHaveAttribute('type', 'email');
    expect(emailInput).toHaveAttribute('autocomplete', 'username');
    expect(emailInput).toHaveAttribute('spellcheck', 'false');
    expect(emailInput).toBeRequired();

    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 재설정 안내 받기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '요청이 너무 많습니다. 30초 후 다시 시도해 주세요.',
    );

    fireEvent.click(screen.getByRole('button', { name: '비밀번호 재설정 안내 받기' }));

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith('user@example.com');
      expect(screen.getByRole('status')).toHaveTextContent(
        '입력하신 이메일로 비밀번호 재설정 안내를 발송했습니다.',
      );
    });
  });

  it('/reset-password에서 ?token= 자동 바인딩, autocomplete="new-password", 표시 토글 및 만료 토큰 오류(AUTH_PASSWORD_RESET_TOKEN_INVALID)를 처리한다', async () => {
    const confirmSpy = vi
      .spyOn(authService, 'confirmPasswordReset')
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: ErrorCode.AUTH_PASSWORD_RESET_TOKEN_INVALID,
          message: 'expired token',
        }),
      )
      .mockResolvedValueOnce(null);

    render(
      <MemoryRouter initialEntries={['/reset-password?token=abc123token']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/forgot-password" element={<div>비밀번호 찾기</div>} />
          <Route path="/login" element={<div>로그인 페이지</div>} />
        </Routes>
      </MemoryRouter>,
    );

    const tokenInput = screen.getByLabelText('재설정 토큰');
    expect(tokenInput).toHaveValue('abc123token');

    const newPwInput = screen.getByLabelText('새 비밀번호');
    const confirmPwInput = screen.getByLabelText('새 비밀번호 확인');
    expect(newPwInput).toHaveAttribute('autocomplete', 'new-password');
    expect(newPwInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: '새 비밀번호 표시' });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggleBtn);
    expect(newPwInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: '새 비밀번호 숨기기' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.change(newPwInput, { target: { value: 'NewStrongPass123!' } });
    fireEvent.change(confirmPwInput, { target: { value: 'NewStrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: '새 비밀번호로 변경' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '비밀번호 재설정 링크가 유효하지 않거나 만료되었습니다.',
    );

    fireEvent.click(screen.getByRole('button', { name: '새 비밀번호로 변경' }));
    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith({
        token: 'abc123token',
        newPassword: 'NewStrongPass123!',
      });
      expect(screen.getByRole('status')).toHaveTextContent('비밀번호가 성공적으로 변경되었습니다.');
    });
  });
});
