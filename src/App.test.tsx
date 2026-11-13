import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '@/lib/api-client';
import { ThemeProvider } from '@/lib/theme';
import App from './App';

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('App 초기 렌더링 및 헬스체크', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('백엔드 헬스체크 응답 성공 시 서비스 상태와 내비게이션을 표시한다', async () => {
    const getSpy = vi.spyOn(apiClient, 'apiGet').mockResolvedValueOnce({
      status: 'UP',
      service: 'phill-log-back',
    });

    renderApp();

    expect(screen.getByRole('heading', { name: '필로그 (phill-log)' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: '주 메뉴' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: '모바일 하단 메뉴' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('UP (phill-log-back)')).toBeInTheDocument();
    });
    expect(getSpy).toHaveBeenCalledWith('/health');
  });

  it('백엔드 헬스체크 실패 시 오류 안내를 표시한다', async () => {
    vi.spyOn(apiClient, 'apiGet').mockRejectedValueOnce(new Error('Network Error'));

    renderApp();

    await waitFor(() => {
      expect(
        screen.getByText('연결 실패 (로컬 백엔드 실행 여부를 확인하세요)'),
      ).toBeInTheDocument();
    });
  });
});
