import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as userService from '@/services/user.service';
import { SignupPage } from './SignupPage';

describe('SignupPage 폼 검증 및 회원가입 연동', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(authService, 'refreshSession').mockRejectedValue(new Error('No session'));
  });

  it('비밀번호 8자 미만 입력 시 검증 오류를 표시한다', async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/signup']}>
          <Routes>
            <Route path="/signup" element={<SignupPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'new@yakieum.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByLabelText('이름'), {
      target: { value: '김약이음' },
    });
    fireEvent.click(screen.getByRole('button', { name: '회원가입 완료' }));

    await waitFor(() => {
      expect(screen.getByText('비밀번호는 8자 이상이어야 합니다.')).toBeInTheDocument();
    });
  });

  it('회원가입 성공 시 defaultProfileId를 활성화하고 홈으로 이동한다', async () => {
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
      createdAt: '2026-11-13T09:00:00+09:00',
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/signup']}>
          <Routes>
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/" element={<div>가입 후 홈</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      screen.getByText(
        '임신·수유 여부와 알레르기 정보는 가입 직후 맞춤 안전 설정에서 등록할 수 있습니다.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'new@yakieum.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText('이름'), {
      target: { value: '김약이음' },
    });
    fireEvent.click(screen.getByRole('button', { name: '회원가입 완료' }));

    await waitFor(() => {
      expect(screen.getByText('가입 후 홈')).toBeInTheDocument();
    });

    expect(signupSpy).toHaveBeenCalledWith({
      email: 'new@yakieum.com',
      password: 'Password123!',
      name: '김약이음',
      birthDate: undefined,
      gender: undefined,
    });
    expect(localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)).toBe('21');
    expect(localStorage.getItem('yakieum-safety-onboarding-pending-profile:21')).toBe('1');
  });
});
