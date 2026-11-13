import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as userService from '@/services/user.service';
import { ProtectedRoute } from './ProtectedRoute';

describe('ProtectedRoute 접근 제어', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('비인증 사용자는 /login 경로로 리다이렉트된다', async () => {
    vi.spyOn(authService, 'refreshSession').mockRejectedValueOnce(new Error('No session'));

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<div>로그인 페이지</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<div>보호된 홈</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('로그인 페이지')).toBeInTheDocument();
    });
    expect(screen.queryByText('보호된 홈')).not.toBeInTheDocument();
  });

  it('인증된 사용자는 보호된 컨텐츠에 접근할 수 있다', async () => {
    vi.spyOn(authService, 'refreshSession').mockResolvedValueOnce({
      accessToken: 'token-123',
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

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/login" element={<div>로그인 페이지</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<div>보호된 홈</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('보호된 홈')).toBeInTheDocument();
    });
  });
});
