import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/lib/theme';
import { LegalPage } from './LegalPage';

function renderLegalRoute(initialPath: '/terms' | '/privacy') {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/terms" element={<LegalPage documentId="terms" />} />
          <Route path="/privacy" element={<LegalPage documentId="privacy" />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('LegalPage 공개 약관 및 개인정보처리방침 페이지', () => {
  it('/terms 경로에서 서비스 이용약관 전문과 문서 전환 링크를 표시한다', () => {
    renderLegalRoute('/terms');

    expect(
      screen.getByRole('heading', { level: 1, name: '약이음 서비스 이용약관' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /제3조 \(의료 행위 비대체 및 면책 고지\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '서비스 이용약관' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });

  it('/privacy 경로에서 개인정보처리방침과 민감정보(건강·복약 정보) 처리 안내를 함께 표시한다', () => {
    renderLegalRoute('/privacy');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: '개인정보 수집 및 이용 동의 (개인정보처리방침)',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: '민감정보(건강·복약 정보) 수집 및 이용 동의',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
