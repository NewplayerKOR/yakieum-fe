import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/lib/theme';
import { LandingPage } from './LandingPage';

function renderLandingPage() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/']}>
        <LandingPage />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('LandingPage 비로그인 최초 방문자 서비스 소개 페이지', () => {
  const originalCss = window.CSS;
  const originalMatchMedia = window.matchMedia;
  const originalIO = window.IntersectionObserver;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'CSS', {
      configurable: true,
      writable: true,
      value: originalCss,
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(window, 'IntersectionObserver', {
      configurable: true,
      writable: true,
      value: originalIO,
    });
  });

  it('핵심 가치 4대 기능, 3단계 시작 흐름, [로그인]·[회원가입] CTA와 테마 토글을 렌더링한다', () => {
    renderLandingPage();

    expect(
      screen.getByRole('heading', { level: 1, name: /약과 사람을 잇는 가장 안전한 복약 관리/ }),
    ).toBeInTheDocument();

    const loginLinks = screen.getAllByRole('link', { name: '로그인' });
    const signupLinks = screen.getAllByRole('link', { name: '회원가입' });
    expect(loginLinks.length).toBeGreaterThanOrEqual(3);
    expect(signupLinks.length).toBeGreaterThanOrEqual(3);
    for (const link of loginLinks) {
      expect(link).toHaveAttribute('href', '/login');
    }
    for (const link of signupLinks) {
      expect(link).toHaveAttribute('href', '/signup');
    }

    expect(screen.getByRole('heading', { name: '원터치 복약 체크 · 정시 알림' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '다중 프로필 · 보호자 공유' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '식약처 DUR · 처방전 등록' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '월간 캘린더 · 복약 리포트' })).toBeInTheDocument();
    expect(screen.getByText('STEP 01')).toBeInTheDocument();
    expect(screen.getByText('STEP 02')).toBeInTheDocument();
    expect(screen.getByText('STEP 03')).toBeInTheDocument();
  });

  it('Scroll-Driven Animations 미지원 + no-preference 환경에서 IntersectionObserver 경량 폴백이 pending → visible로 전환한다', () => {
    Object.defineProperty(window, 'CSS', {
      configurable: true,
      writable: true,
      value: { supports: vi.fn(() => false) },
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('no-preference'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    let capturedCallback: IntersectionObserverCallback | null = null;
    const observeMock = vi.fn();
    const unobserveMock = vi.fn();
    const disconnectMock = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        capturedCallback = cb;
      }
      observe = observeMock;
      unobserve = unobserveMock;
      disconnect = disconnectMock;
    }

    Object.defineProperty(window, 'IntersectionObserver', {
      configurable: true,
      writable: true,
      value: MockIntersectionObserver,
    });

    const { container } = renderLandingPage();
    const revealEls = container.querySelectorAll<HTMLElement>('.yakieum-scroll-reveal');
    expect(revealEls.length).toBeGreaterThan(0);
    expect(revealEls[0]).toHaveAttribute('data-reveal-state', 'pending');
    expect(observeMock).toHaveBeenCalledTimes(revealEls.length);

    capturedCallback!(
      [{ isIntersecting: true, target: revealEls[0] } as unknown as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    expect(revealEls[0]).toHaveAttribute('data-reveal-state', 'visible');
    expect(unobserveMock).toHaveBeenCalledWith(revealEls[0]);
  });

  it('prefers-reduced-motion: reduce 환경에서는 IntersectionObserver pending 숨김을 적용하지 않는다', () => {
    Object.defineProperty(window, 'CSS', {
      configurable: true,
      writable: true,
      value: { supports: vi.fn(() => false) },
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('reduce'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { container } = renderLandingPage();
    const revealEls = container.querySelectorAll<HTMLElement>('.yakieum-scroll-reveal');
    expect(revealEls.length).toBeGreaterThan(0);
    for (const el of revealEls) {
      expect(el).not.toHaveAttribute('data-reveal-state', 'pending');
    }
  });
});
