import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingMedia } from '@/components/landing/LandingMedia';
import type { LandingMediaItem } from '@/data/landing-media';
import { THEME_STORAGE_KEY, ThemeProvider } from '@/lib/theme';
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

describe('LandingPage 시각적 스크롤 스토리텔링 및 LandingMedia', () => {
  const originalCss = window.CSS;
  const originalMatchMedia = window.matchMedia;
  const originalIO = window.IntersectionObserver;
  const originalPlay = HTMLMediaElement.prototype.play;
  const originalPause = HTMLMediaElement.prototype.pause;
  const originalLoad = HTMLMediaElement.prototype.load;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLMediaElement.prototype.pause = vi.fn();
    HTMLMediaElement.prototype.load = vi.fn();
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
    HTMLMediaElement.prototype.play = originalPlay;
    HTMLMediaElement.prototype.pause = originalPause;
    HTMLMediaElement.prototype.load = originalLoad;
  });

  it('Hero LCP 이미지(fetchpriority="high"·미lazy), 하단 챕터 이미지(loading="lazy"·fetchpriority 미지정), 영상·3단계·[로그인]/[회원가입] CTA를 렌더링한다', () => {
    const { container } = renderLandingPage();

    expect(
      screen.getByRole('heading', { level: 1, name: /약과 사람을 잇는 안전한 복약 관리/ }),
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

    // Hero LCP 이미지: fetchpriority="high", loading="lazy" 미적용, 명시적 width/height
    const heroImg = screen.getByRole('img', {
      name: /약이음 홈 화면에서 가족별 오늘 복약 달성 현황/,
    });
    expect(heroImg).toHaveAttribute('fetchpriority', 'high');
    expect(heroImg).not.toHaveAttribute('loading', 'lazy');
    expect(heroImg).toHaveAttribute('width', '1080');
    expect(heroImg).toHaveAttribute('height', '720');

    // 하단 챕터 이미지: loading="lazy" 적용, fetchpriority="low" 미사용
    const familyImg = screen.getByRole('img', {
      name: /본인, 부모님, 자녀 프로필을 한 계정에서 전환/,
    });
    expect(familyImg).toHaveAttribute('loading', 'lazy');
    expect(familyImg).not.toHaveAttribute('fetchpriority');

    const durImg = screen.getByRole('img', {
      name: /복용 중인 약물 목록에서 식약처 DUR/,
    });
    expect(durImg).toHaveAttribute('loading', 'lazy');
    expect(durImg).not.toHaveAttribute('fetchpriority');

    const calendarImg = screen.getByRole('img', {
      name: /월간 복약 캘린더에서 날짜별 완료/,
    });
    expect(calendarImg).toHaveAttribute('loading', 'lazy');
    expect(calendarImg).not.toHaveAttribute('fetchpriority');

    // 챕터 1 무음 루프 데모 <video>: loading="lazy" · width/height · muted/loop/playsinline
    const demoVideo = container.querySelector('video');
    expect(demoVideo).not.toBeNull();
    expect(demoVideo).toHaveAttribute('loading', 'lazy');
    expect(demoVideo).toHaveAttribute('width', '1080');
    expect(demoVideo).toHaveAttribute('height', '720');
    expect(demoVideo).toHaveAttribute('loop');
    expect(demoVideo).toHaveAttribute('playsinline');

    // 4개 시각 스토리 챕터 헤드라인 및 3단계 시작 흐름 확인
    expect(screen.getByRole('heading', { name: '탭 한 번으로 끝나는 오늘의 복약' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '부모님과 아이의 약도 함께 챙겨요' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '처방전 사진 한 장으로 안전 점검까지' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '꾸준한 기록을 진료 리포트로' })).toBeInTheDocument();
    expect(screen.getByText('STEP 01')).toBeInTheDocument();
    expect(screen.getByText('STEP 02')).toBeInTheDocument();
    expect(screen.getByText('STEP 03')).toBeInTheDocument();

    // 데스크톱 확장 헤더 및 푸터 약관·개인정보처리방침 링크 확인
    expect(screen.getByTestId('landing-header-inner')).toHaveClass('max-w-[1440px]');
    expect(screen.getByRole('link', { name: '서비스 이용약관' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute('href', '/privacy');
  });

  it('자동 재생 영상의 일시정지/재생 토글 버튼(WCAG 2.2.2)이 pause/play를 제어하고 aria-pressed를 중복 지정하지 않는다', () => {
    renderLandingPage();

    const pauseBtn = screen.getByRole('button', { name: '영상 일시정지' });
    expect(pauseBtn).not.toHaveAttribute('aria-pressed');

    fireEvent.click(pauseBtn);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();

    const playBtn = screen.getByRole('button', { name: '영상 재생' });
    expect(playBtn).not.toHaveAttribute('aria-pressed');

    fireEvent.click(playBtn);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '영상 일시정지' })).toBeInTheDocument();
  });

  it('prefers-reduced-motion: reduce 환경에서는 영상 자동 재생을 중단해 정적 포스터를 유지하고 IO pending 숨김을 적용하지 않는다', () => {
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

    const demoVideo = container.querySelector('video');
    expect(demoVideo).not.toBeNull();
    expect(demoVideo).not.toHaveAttribute('autoplay');
    expect(screen.getByRole('button', { name: '영상 재생' })).toBeInTheDocument();

    const revealEls = container.querySelectorAll<HTMLElement>('.yakieum-scroll-reveal');
    expect(revealEls.length).toBeGreaterThan(0);
    for (const el of revealEls) {
      expect(el).not.toHaveAttribute('data-reveal-state', 'pending');
    }
  });

  it('HTMLMediaElement.prototype.loading 미지원 브라우저에서 <video>는 IntersectionObserver 진입 시 poster·source를 지연 활성화한다', () => {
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

    const videoItem: LandingMediaItem = {
      id: 'intake',
      kind: 'video',
      width: 1080,
      height: 720,
      frameLabel: '원터치 복약 시연',
      alt: '원터치 복약 체크 영상',
      caption: '복약 완료 시연',
      fallbackBadge: '01',
      fallbackTitle: '원터치 복약',
      fallbackHighlights: ['즉시 반영'],
      sources: {
        webmSrc: '/landing/chapter-intake-light.webm',
        mp4Src: '/landing/chapter-intake-light.mp4',
        posterSrc: '/landing/chapter-intake-light-poster.webp',
      },
    };

    const { container } = render(
      <ThemeProvider>
        <LandingMedia item={videoItem} priority="below-fold" />
      </ThemeProvider>,
    );

    const videoEl = container.querySelector('video')!;
    expect(videoEl).toHaveAttribute('loading', 'lazy');
    expect(videoEl).toHaveAttribute('preload', 'none');
    expect(videoEl).not.toHaveAttribute('poster');
    expect(videoEl).toHaveAttribute('data-poster', '/landing/chapter-intake-light-poster.webp');

    const sourcesBefore = container.querySelectorAll('source');
    expect(sourcesBefore[0]).not.toHaveAttribute('src');
    expect(sourcesBefore[0]).toHaveAttribute('data-src', '/landing/chapter-intake-light.webm');

    // 뷰포트 진입 시 poster · preload="metadata" · source[src] 활성화
    act(() => {
      capturedCallback!(
        [{ isIntersecting: true, target: videoEl } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    expect(videoEl).toHaveAttribute('preload', 'metadata');
    expect(videoEl).toHaveAttribute('poster', '/landing/chapter-intake-light-poster.webp');
    const sourcesAfter = container.querySelectorAll('source');
    expect(sourcesAfter[0]).toHaveAttribute('src', '/landing/chapter-intake-light.webm');
    expect(sourcesAfter[1]).toHaveAttribute('src', '/landing/chapter-intake-light.mp4');
  });

  it('LandingMedia는 GIF 포맷 일시정지(정적 포스터 전환) 및 미디어 로드 실패 시 앱 UI 폴백 카드를 렌더링한다', () => {
    const gifItem: LandingMediaItem = {
      id: 'intake',
      kind: 'gif',
      width: 1080,
      height: 720,
      frameLabel: 'GIF 데모',
      alt: '복약 체크 GIF 데모',
      caption: 'GIF 시연',
      fallbackBadge: 'GIF 폴백 배지',
      fallbackTitle: 'GIF 폴백 제목',
      fallbackHighlights: ['핵심 기능 1'],
      sources: {
        src: '/landing/demo.gif',
        posterSrc: '/landing/demo-poster.webp',
      },
    };

    const { container } = render(
      <ThemeProvider>
        <LandingMedia item={gifItem} priority="below-fold" />
      </ThemeProvider>,
    );

    const img = screen.getByRole('img', { name: '복약 체크 GIF 데모' });
    expect(img).toHaveAttribute('src', '/landing/demo.gif');
    expect(img).toHaveAttribute('loading', 'lazy');

    // GIF 일시정지 시 정적 포스터 프레임으로 전환
    fireEvent.click(screen.getByRole('button', { name: '애니메이션 일시정지' }));
    expect(img).toHaveAttribute('src', '/landing/demo-poster.webp');
    expect(screen.getByRole('button', { name: '애니메이션 재생' })).toBeInTheDocument();

    // 로드 실패 시 정돈된 앱 UI 폴백 카드로 대체
    fireEvent.error(img);
    expect(container.querySelector('[data-landing-media-fallback="true"]')).not.toBeNull();
    expect(screen.getByText('GIF 폴백 제목')).toBeInTheDocument();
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

    const callbacks: IntersectionObserverCallback[] = [];
    const observeMock = vi.fn();
    const unobserveMock = vi.fn();
    const disconnectMock = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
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

    act(() => {
      for (const cb of callbacks) {
        cb(
          [{ isIntersecting: true, target: revealEls[0] } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
    });
    expect(revealEls[0]).toHaveAttribute('data-reveal-state', 'visible');
    expect(unobserveMock).toHaveBeenCalledWith(revealEls[0]);
  });

  it('데스크톱(>= 64rem) 환경에서 Sticky Split Scrollytelling 스테이지와 챕터 바로가기 버튼을 렌더링한다', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('min-width: 64rem') || query.includes('no-preference'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { container } = renderLandingPage();

    const chapterNav = screen.getByRole('navigation', { name: '기능 챕터 바로가기' });
    expect(chapterNav).toBeInTheDocument();
    const step2Btn = screen.getByRole('button', { name: /02\s*가족 케어/ });
    fireEvent.click(step2Btn);
    expect(step2Btn).toHaveAttribute('aria-current', 'step');

    const panels = container.querySelectorAll('.landing-story-panel');
    expect(panels).toHaveLength(4);
    expect(panels[1]).toHaveAttribute('data-active', 'true');
  });

  it('다크 테마에서도 챕터 01 원터치 복약 영상은 공통 정상 영상·포스터로 폴백하고 정적 캡처는 다크 에셋을 사용한다', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    const { container } = renderLandingPage();

    const heroImg = screen.getByRole('img', {
      name: /약이음 홈 화면에서 가족별 오늘 복약 달성 현황/,
    });
    expect(heroImg).toHaveAttribute('src', '/landing/hero-dashboard-dark.webp');

    const demoVideo = container.querySelector('video');
    expect(demoVideo).not.toBeNull();
    const posterAttr = demoVideo?.getAttribute('poster') ?? demoVideo?.getAttribute('data-poster');
    expect(posterAttr).toBe('/landing/chapter-intake-light-poster.webp');

    const sources = Array.from(container.querySelectorAll('video source')).map(
      (source) => source.getAttribute('src') ?? source.getAttribute('data-src'),
    );
    expect(sources).toEqual([
      '/landing/chapter-intake-light.webm',
      '/landing/chapter-intake-light.mp4',
    ]);
  });
});
