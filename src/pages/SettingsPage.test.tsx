import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import { setAccessToken } from '@/lib/auth-token';
import { ThemeProvider } from '@/lib/theme';
import * as authService from '@/services/auth.service';
import * as userService from '@/services/user.service';
import { SettingsPage } from './SettingsPage';

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <Routes>
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/login" element={<div>로그인 이동</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('SettingsPage 내 정보 수정 및 로그아웃', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    setAccessToken('valid-token');
    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'valid-token',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@phillog.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
  });

  it('이름과 알림 설정을 수정하고 PATCH /api/v1/users/me를 호출한다', async () => {
    const updateSpy = vi.spyOn(userService, 'updateMyInfo').mockResolvedValueOnce({
      userId: 1,
      email: 'user@phillog.com',
      name: '홍길동(보호자)',
      authProvider: 'LOCAL',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });

    renderSettings();

    const nameInput = await screen.findByLabelText('이름');
    await waitFor(() => {
      expect(nameInput).toHaveValue('홍길동');
    });

    fireEvent.change(nameInput, { target: { value: '홍길동(보호자)' } });
    fireEvent.click(screen.getByLabelText(/전체 Web Push 알림 수신/));
    fireEvent.click(screen.getByRole('button', { name: '변경사항 저장' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        '내 정보 및 알림 설정이 저장되었습니다.',
      );
    });

    expect(updateSpy).toHaveBeenCalledWith({
      name: '홍길동(보호자)',
      pushEnabled: false,
      timezone: 'Asia/Seoul',
    });
  });

  it('로그아웃 버튼 클릭 시 로그아웃 API 호출 후 /login으로 이동한다', async () => {
    const logoutSpy = vi.spyOn(authService, 'logout').mockResolvedValueOnce();

    renderSettings();

    await screen.findByLabelText('이름');
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    await waitFor(() => {
      expect(screen.getByText('로그인 이동')).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});
