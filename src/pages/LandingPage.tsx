import {
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  Pill,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LandingMedia } from '@/components/landing/LandingMedia';
import { buttonVariants } from '@/components/ui/button';
import { LANDING_MEDIA, type LandingMediaId } from '@/data/landing-media';
import { cn } from '@/lib/utils';

interface StoryChapter {
  id: Exclude<LandingMediaId, 'hero'>;
  number: string;
  navLabel: string;
  tag: string;
  headline: string;
  summary: string;
  highlights: readonly [string, string];
  Icon: typeof BellRing;
}

const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    id: 'intake',
    number: '01',
    navLabel: '원터치 복약',
    tag: '원터치 복약 · 정시 알림',
    headline: '탭 한 번으로 끝나는 오늘의 복약',
    summary: '알림을 받고 먹었어요를 누르면 대기 없이 즉시 기록되고 잔여 수량까지 자동 반영됩니다.',
    highlights: ['원터치 · 일괄 체크', '오프라인 임시 저장 · 앱 배지 동기화'],
    Icon: BellRing,
  },
  {
    id: 'family',
    number: '02',
    navLabel: '가족 케어',
    tag: '가족 · 보호자 공동 케어',
    headline: '부모님과 아이의 약도 함께 챙겨요',
    summary:
      '한 계정에서 가족 프로필을 전환하고 초대 코드로 보호자를 연결해 가족의 복약을 함께 돌봅니다.',
    highlights: ['공동 관리 · 열람 전용 권한 분리', '가족 전체 오늘 복약 대시보드'],
    Icon: Users,
  },
  {
    id: 'dur',
    number: '03',
    navLabel: '처방전 · DUR',
    tag: '처방전 등록 · 식약처 DUR',
    headline: '처방전 사진 한 장으로 안전 점검까지',
    summary:
      '처방전·약봉투를 촬영해 약물과 일정을 채우고 식약처 DUR 기준으로 금기·중복 성분을 바로 확인합니다.',
    highlights: ['처방전 사진 분석 후 즉시 폐기', '병용·임부금기 · 고령자 주의 표시'],
    Icon: ShieldCheck,
  },
  {
    id: 'calendar',
    number: '04',
    navLabel: '캘린더 · 리포트',
    tag: '월간 캘린더 · 복약 리포트',
    headline: '꾸준한 기록을 진료 리포트로',
    summary:
      '일자별 복약 현황과 취약 시간대를 달력에서 한눈에 보고, 병원·약국에 바로 제시할 리포트를 출력하세요.',
    highlights: ['월간 완료·미복용 배지 · 스트릭 분석', '병원·약국 제시용 PDF·인쇄 리포트'],
    Icon: CalendarCheck2,
  },
] as const;

const ONBOARDING_STEPS = [
  {
    step: '01',
    title: '프로필 · 생활 시간대 설정',
    summary: '아침·점심·저녁·취침 전 시각과 임신·수유·알레르기 안전 정보를 등록합니다.',
  },
  {
    step: '02',
    title: '처방전 · 통합 검색 약물 등록',
    summary: '식약처 DUR 점검을 거쳐 복용 약물과 복약 스케줄을 한 번에 완성합니다.',
  },
  {
    step: '03',
    title: '정시 알림 · 원터치 체크',
    summary: '알림에 맞춰 원터치로 기록하고 월간 캘린더와 진료 리포트로 이어갑니다.',
  },
] as const;

function getMatchesMedia(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

function supportsNativeScrollDriven(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.CSS?.supports === 'function' &&
    window.CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)')
  );
}

/**
 * Scroll-Driven Animations(`animation-timeline: view()` + `animation-range: entry`) 미지원
 * 브라우저에서만 `prefers-reduced-motion: no-preference` 조건으로 경량 IntersectionObserver 폴백을 적용한다.
 */
function useLandingScrollRevealFallback(containerRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') {
      return;
    }

    const supportsNativeViewTimeline =
      typeof window.CSS?.supports === 'function' &&
      window.CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
    if (supportsNativeViewTimeline) {
      return;
    }

    const prefersMotion = getMatchesMedia('(prefers-reduced-motion: no-preference)');
    if (!prefersMotion || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const targets = Array.from(container.querySelectorAll<HTMLElement>('.yakieum-scroll-reveal'));
    if (targets.length === 0) {
      return;
    }

    for (const target of targets) {
      target.setAttribute('data-reveal-state', 'pending');
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-reveal-state', 'visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );

    for (const target of targets) {
      observer.observe(target);
    }

    return () => {
      observer.disconnect();
    };
  }, [containerRef]);
}

/**
 * 비로그인 최초 방문자용 서비스 소개 페이지 (`/`).
 * - 데스크톱(>= 64rem): 풀블리드 에디토리얼 섹션(max-w-[1440px]), 대형 타이포그래피, Sticky Split Scrollytelling 및 챕터 인덱스 탭
 * - 모바일(< 64rem) 및 모션 축소 환경: 1-Screen Hero와 1화면 1챕터 선형 스크롤 리빌 UX
 */
export function LandingPage() {
  const mainRef = useRef<HTMLElement | null>(null);
  const stepRefs = useRef<Array<HTMLElement | null>>([]);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    getMatchesMedia('(min-width: 64rem)'),
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    getMatchesMedia('(prefers-reduced-motion: reduce)'),
  );
  const [activeChapterIndex, setActiveChapterIndex] = useState<number>(0);

  useLandingScrollRevealFallback(mainRef);

  // 반응형 데스크톱(>= 64rem) 및 모션 축소 선호 변경 감지
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const desktopQuery = window.matchMedia('(min-width: 64rem)');
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleDesktopChange = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches);
    };
    const handleReducedChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    desktopQuery.addEventListener('change', handleDesktopChange);
    reducedQuery.addEventListener('change', handleReducedChange);
    return () => {
      desktopQuery.removeEventListener('change', handleDesktopChange);
      reducedQuery.removeEventListener('change', handleReducedChange);
    };
  }, []);

  const useStickySplitLayout = isDesktopViewport && !prefersReducedMotion;
  const nativeScrollDriven = supportsNativeScrollDriven();

  // 데스크톱 Sticky Split 챕터 활성 인덱스 추적 (비지원 브라우저 전환 폴백 + 활성 패널 인터랙션 제어)
  useEffect(() => {
    if (!useStickySplitLayout || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const elements = stepRefs.current.filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIndex = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const idx = Number((entry.target as HTMLElement).dataset.storyIndex);
          if (Number.isInteger(idx) && entry.intersectionRatio >= bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIndex = idx;
          }
        }
        if (bestIndex >= 0) {
          setActiveChapterIndex(bestIndex);
        }
      },
      {
        rootMargin: '-28% 0px -38% 0px',
        threshold: [0.15, 0.35, 0.6],
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [useStickySplitLayout]);

  const handleJumpToChapter = (index: number) => {
    setActiveChapterIndex(index);
    const targetEl = stepRefs.current[index];
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  };

  return (
    <div className="min-h-dvh bg-canvas text-foreground">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        본문으로 건너뛰기
      </a>

      <header className="safe-header-padding sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div
          data-testid="landing-header-inner"
          className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:min-h-[4.5rem] lg:px-10 xl:px-14"
        >
          <div className="flex items-center gap-8">
            <Link
              to="/"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-1 text-xl font-extrabold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:text-2xl"
            >
              <Pill className="h-6 w-6 shrink-0 text-icon-brand lg:h-7 lg:w-7" aria-hidden="true" />
              <span>약이음</span>
            </Link>

            <nav aria-label="소개 섹션 바로가기" className="hidden items-center gap-1 lg:flex">
              <a
                href="#landing-story-heading"
                className="inline-flex min-h-11 items-center rounded-xl px-3.5 text-base font-semibold text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                핵심 기능
              </a>
              <a
                href="#landing-steps-heading"
                className="inline-flex min-h-11 items-center rounded-xl px-3.5 text-base font-semibold text-muted-foreground transition-colors hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                시작 방법
              </a>
            </nav>
          </div>

          <nav aria-label="시작 메뉴" className="flex items-center gap-1.5 sm:gap-2.5">
            <ThemeToggle mode="two-state" className="md:hidden" />
            <ThemeToggle compact className="hidden md:inline-flex" />
            <Link
              to="/login"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'min-h-11 px-3 sm:px-4 lg:px-5 lg:text-base',
              )}
            >
              로그인
            </Link>
            <Link
              to="/signup"
              className={cn(
                buttonVariants({ variant: 'default', size: 'sm' }),
                'min-h-11 px-3 sm:px-4 lg:px-5 lg:text-base',
              )}
            >
              회원가입
            </Link>
          </nav>
        </div>
        {/* 페이지 전체 스크롤 진행 인디케이터 (CSS scroll() 타임라인) */}
        <div aria-hidden="true" className="h-0.5 w-full overflow-hidden bg-transparent">
          <div className="landing-scroll-progress h-full w-full bg-primary" />
        </div>
      </header>

      <main ref={mainRef} id="landing-main" tabIndex={-1} className="focus:outline-none">
        {/* Hero 밴드: 데스크톱 풀블리드 Split Editorial / 모바일 집중형 Hero */}
        <section
          aria-labelledby="landing-hero-heading"
          className="border-b border-border-subtle bg-surface"
        >
          <div className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 sm:py-12 lg:px-10 lg:py-20 xl:px-14 xl:py-24">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">
              <div className="space-y-5 lg:col-span-5 lg:space-y-7">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage px-3.5 py-1.5 text-sm font-semibold text-sage-foreground lg:px-4 lg:text-[0.9375rem]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                  복약 알림 · 가족 공동 케어 · 식약처 DUR
                </span>

                <h1
                  id="landing-hero-heading"
                  className="text-[clamp(2rem,1.35rem+2.2vw,3.625rem)] leading-[1.15] font-extrabold tracking-tight text-foreground"
                >
                  약과 사람을 잇는 안전한 복약 관리
                </h1>

                <p className="max-w-[44ch] text-base leading-relaxed text-muted-foreground sm:text-lg lg:text-xl">
                  내 약부터 부모님·아이의 복약까지. 정시 알림과 원터치 체크, 식약처 DUR 점검을
                  한 화면에서 이어갑니다.
                </p>

                <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                  <Link
                    to="/signup"
                    className={cn(
                      buttonVariants({ variant: 'default', size: 'lg' }),
                      'min-h-12 w-full sm:w-auto sm:min-w-44 lg:min-h-14 lg:px-8 lg:text-lg',
                    )}
                  >
                    회원가입
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/login"
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'lg' }),
                      'min-h-12 w-full sm:w-auto sm:min-w-36 lg:min-h-14 lg:px-7 lg:text-lg',
                    )}
                  >
                    로그인
                  </Link>
                </div>

                <ul className="flex flex-wrap gap-2 pt-2 text-sm font-medium text-muted-foreground lg:gap-2.5 lg:text-[0.9375rem]">
                  <li className="rounded-full bg-subtle px-3.5 py-1.5">오프라인 원터치 기록</li>
                  <li className="rounded-full bg-subtle px-3.5 py-1.5">식약처 DUR 안전 점검</li>
                  <li className="rounded-full bg-subtle px-3.5 py-1.5">가족 보호자 공동 케어</li>
                </ul>
              </div>

              <div className="lg:col-span-7">
                <LandingMedia
                  item={LANDING_MEDIA.hero}
                  priority="hero"
                  className="lg:shadow-xl"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4개 시각 스토리 챕터: PC 확장 Sticky Split Scrollytelling / 모바일 1화면 1챕터 */}
        <section
          aria-labelledby="landing-story-heading"
          className="landing-scrollytelling bg-canvas"
        >
          <div className="mx-auto w-full max-w-[1440px] space-y-10 px-4 py-14 sm:px-6 sm:py-20 lg:space-y-12 lg:px-10 lg:py-28 xl:px-14">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <p className="text-sm font-bold text-primary lg:text-base">실제 화면으로 보는 약이음</p>
                <h2
                  id="landing-story-heading"
                  className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
                >
                  다양한 4가지 핵심 경험
                </h2>
              </div>

              {useStickySplitLayout && (
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="navigation"
                  aria-label="기능 챕터 바로가기"
                >
                  {STORY_CHAPTERS.map((chapter, index) => (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => handleJumpToChapter(index)}
                      aria-current={activeChapterIndex === index ? 'step' : undefined}
                      className={cn(
                        'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:text-[0.9375rem]',
                        activeChapterIndex === index
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border-subtle bg-surface text-muted-foreground hover:bg-subtle hover:text-foreground',
                      )}
                    >
                      <span className="tabular-nums">{chapter.number}</span>
                      <span>{chapter.navLabel}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {useStickySplitLayout ? (
              <div className="grid grid-cols-12 items-start gap-10 xl:gap-14">
                {/* 좌측 스크롤 트래킹 스토리 챕터 */}
                <div className="col-span-5 space-y-10">
                  {STORY_CHAPTERS.map((chapter, index) => {
                    const Icon = chapter.Icon;
                    const isCurrent = activeChapterIndex === index;
                    return (
                      <article
                        key={chapter.id}
                        ref={(el) => {
                          stepRefs.current[index] = el;
                        }}
                        data-story-index={index}
                        data-active={isCurrent ? 'true' : undefined}
                        className={cn(
                          'landing-story-step flex min-h-[58svh] flex-col justify-center rounded-3xl border p-8 transition-colors xl:p-10',
                          isCurrent
                            ? 'border-sage-border bg-surface shadow-sm'
                            : 'border-border-subtle bg-surface/70',
                        )}
                      >
                        <div className="space-y-5">
                          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-sage-border bg-sage px-4 py-1.5 text-sm font-semibold text-sage-foreground">
                            <Icon className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                            <span>
                              {chapter.number} · {chapter.tag}
                            </span>
                          </span>
                          <h3 className="text-2xl leading-snug font-bold tracking-tight text-foreground xl:text-3xl">
                            {chapter.headline}
                          </h3>
                          <p className="text-base leading-relaxed text-muted-foreground xl:text-lg">
                            {chapter.summary}
                          </p>
                          <ul className="space-y-2.5 border-t border-border-subtle pt-5 text-sm font-medium text-foreground xl:text-base">
                            {chapter.highlights.map((point) => (
                              <li key={point} className="flex items-start gap-2.5">
                                <CheckCircle2
                                  className="mt-0.5 h-5 w-5 shrink-0 text-icon-brand"
                                  aria-hidden="true"
                                />
                                <span>{point}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* 우측 Sticky 시각 스테이지 */}
                <div className="sticky top-24 col-span-7">
                  <div
                    className="landing-story-stage"
                    data-native-scroll-driven={nativeScrollDriven ? 'true' : 'false'}
                  >
                    {STORY_CHAPTERS.map((chapter, index) => (
                      <div
                        key={chapter.id}
                        className="landing-story-panel"
                        data-active={activeChapterIndex === index ? 'true' : undefined}
                        aria-hidden={activeChapterIndex === index ? undefined : true}
                      >
                        <LandingMedia
                          item={LANDING_MEDIA[chapter.id]}
                          priority="below-fold"
                          isActive={activeChapterIndex === index}
                          className="lg:shadow-xl"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* 모바일(< lg) 및 모션 축소 환경: 1화면 1챕터 선형 스크롤 리빌 */
              <div className="space-y-8 sm:space-y-10">
                {STORY_CHAPTERS.map((chapter) => {
                  const Icon = chapter.Icon;
                  return (
                    <article
                      key={chapter.id}
                      className="yakieum-scroll-reveal space-y-5 rounded-3xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-7"
                    >
                      <div className="space-y-3">
                        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-sage-border bg-sage px-3.5 py-1 text-sm font-semibold text-sage-foreground">
                          <Icon className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                          <span>
                            {chapter.number} · {chapter.tag}
                          </span>
                        </span>
                        <h3 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                          {chapter.headline}
                        </h3>
                        <p className="max-w-[54ch] text-base leading-relaxed text-muted-foreground">
                          {chapter.summary}
                        </p>
                      </div>

                      <LandingMedia item={LANDING_MEDIA[chapter.id]} priority="below-fold" />

                      <ul className="flex flex-wrap gap-2 pt-1 text-sm font-medium text-foreground">
                        {chapter.highlights.map((point) => (
                          <li
                            key={point}
                            className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1.5"
                          >
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-icon-brand"
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 초간단 3단계 시작 흐름 (풀블리드 Surface 밴드) */}
        <section
          aria-labelledby="landing-steps-heading"
          className="border-y border-border-subtle bg-surface"
        >
          <div className="mx-auto w-full max-w-[1440px] space-y-8 px-4 py-14 sm:px-6 sm:py-20 lg:space-y-12 lg:px-10 lg:py-24 xl:px-14">
            <div className="space-y-2">
              <h2
                id="landing-steps-heading"
                className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
              >
                3단계로 바로 시작하세요
              </h2>
              <p className="text-base text-muted-foreground lg:text-lg">
                별도 앱 스토어 설치 없이 웹과 홈 화면 앱(PWA)에서 바로 이용합니다.
              </p>
            </div>

            <ol className="grid grid-cols-1 gap-5 md:grid-cols-3 lg:gap-8">
              {ONBOARDING_STEPS.map(({ step, title, summary }) => (
                <li
                  key={step}
                  className="yakieum-scroll-reveal flex flex-col gap-3 rounded-2xl border border-border-subtle bg-canvas p-6 lg:p-8"
                >
                  <span className="inline-flex w-fit items-center rounded-full border border-sage-border bg-sage px-3.5 py-1 text-sm font-bold tabular-nums text-sage-foreground">
                    STEP {step}
                  </span>
                  <h3 className="text-lg font-bold tracking-tight text-foreground lg:text-xl">
                    {title}
                  </h3>
                  <p className="text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]">
                    {summary}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 하단 CTA 밴드 */}
        <section aria-labelledby="landing-cta-heading" className="bg-canvas">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-24 xl:px-14">
            <div className="yakieum-scroll-reveal flex flex-col items-start justify-between gap-6 rounded-3xl border border-sage-border bg-sage/45 p-6 sm:p-10 lg:flex-row lg:items-center lg:p-14">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-semibold text-sage-foreground lg:text-base">
                  오늘 복약부터 차곡차곡 기록해 보세요
                </p>
                <h2
                  id="landing-cta-heading"
                  className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
                >
                  지금 약이음으로 안전한 복약 관리를 시작할까요?
                </h2>
              </div>

              <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:flex-row">
                <Link
                  to="/login"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'lg' }),
                    'min-h-12 w-full bg-surface sm:w-auto lg:min-h-14 lg:px-7 lg:text-lg',
                  )}
                >
                  로그인
                </Link>
                <Link
                  to="/signup"
                  className={cn(
                    buttonVariants({ variant: 'default', size: 'lg' }),
                    'min-h-12 w-full sm:w-auto lg:min-h-14 lg:px-8 lg:text-lg',
                  )}
                >
                  회원가입
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-surface/80">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-4 py-8 text-center text-sm text-muted-foreground sm:px-6 md:flex-row md:text-left lg:px-10 xl:px-14">
          <p>약이음 (yakieum) · 가족과 함께 챙기는 안전한 복약 관리 서비스</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link
              to="/terms"
              className="touch-target-expand inline-flex items-center rounded font-medium hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              서비스 이용약관
            </Link>
            <Link
              to="/privacy"
              className="touch-target-expand inline-flex items-center rounded font-medium hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              개인정보처리방침
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
