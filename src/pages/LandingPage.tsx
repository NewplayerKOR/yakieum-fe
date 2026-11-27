import {
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  FileText,
  Pill,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const CORE_FEATURES = [
  {
    title: '원터치 복약 체크 · 정시 알림',
    description:
      '아침·점심·저녁·취침 전 예정 시각에 맞춰 푸시 알림을 받고, 한 번의 탭으로 단건·묶음 복약을 기록합니다. 오프라인 환경에서도 임시 저장 후 자동 동기화됩니다.',
    Icon: BellRing,
    highlights: ['정시·다시 알림 · 앱 아이콘 배지', '시간대 묶음 일괄 복약 체크'],
  },
  {
    title: '다중 프로필 · 보호자 공유',
    description:
      '본인부터 부모님·자녀까지 여러 프로필을 한 계정에서 관리합니다. 초대 코드로 가족 보호자를 연결해 대리 복약 체크와 미복용 케어 알림을 주고받을 수 있습니다.',
    Icon: Users,
    highlights: ['소유자·공동 관리·열람 전용 권한', '가족 전체 오늘 복약 대시보드'],
  },
  {
    title: '식약처 DUR · 처방전 등록',
    description:
      '처방전·약봉투 사진으로 약물과 스케줄 초안을 빠르게 등록하고, 식약처 DUR 기준으로 병용금기·임부금기·노인주의·중복 성분을 사전 점검합니다.',
    Icon: ShieldCheck,
    highlights: ['처방전 사진 분석 후 즉시 폐기', '의약품 이름·낱알 모양 통합 검색'],
  },
  {
    title: '월간 캘린더 · 복약 리포트',
    description:
      '일자별 복약 달성 현황과 기간별 순응도 통계, 이상반응 메모를 한눈에 추적합니다. 병원·약국 진료 시 바로 제시하거나 PDF로 인쇄할 수 있는 복약 리포트를 제공합니다.',
    Icon: CalendarCheck2,
    highlights: ['월간 캘린더 · 취약 시간대 분석', '병원·약국 제시용 인쇄/PDF 리포트'],
  },
] as const;

const ONBOARDING_STEPS = [
  {
    step: '01',
    title: '회원가입 및 프로필 설정',
    description:
      '이메일 또는 간편 로그인으로 시작한 뒤 본인·가족의 생활 시간대(아침·점심·저녁·취침 전)와 알레르기·임신·수유 안전 정보를 입력합니다.',
  },
  {
    step: '02',
    title: '처방전·검색으로 약물 등록',
    description:
      '처방전 사진 등록이나 식약처 의약품 통합 검색으로 복용 약물을 추가하고, DUR 주의사항을 확인한 뒤 복약 스케줄을 설정합니다.',
  },
  {
    step: '03',
    title: '정시 알림 받고 원터치 체크',
    description:
      '예정 시각에 알림을 받아 원터치로 복약을 완료하고, 월간 캘린더와 복약 리포트로 꾸준한 복약 습관을 이어갑니다.',
  },
] as const;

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

    const supportsNativeScrollTimeline =
      typeof window.CSS?.supports === 'function' &&
      window.CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
    if (supportsNativeScrollTimeline) {
      return;
    }

    const prefersMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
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
 * 딥 틸·세이지 그린 라이트/다크 디자인 시스템으로 핵심 가치와 3단계 시작 흐름을 안내하고
 * `[로그인]`·`[회원가입]` 진입 경로를 즉시 제공한다.
 */
export function LandingPage() {
  const mainRef = useRef<HTMLElement | null>(null);
  useLandingScrollRevealFallback(mainRef);

  return (
    <div className="min-h-dvh bg-canvas text-foreground">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      >
        본문으로 건너뛰기
      </a>

      <header className="safe-header-padding sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-1 text-xl font-bold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Pill className="h-6 w-6 shrink-0 text-icon-brand" aria-hidden="true" />
            <span>약이음</span>
          </Link>

          <nav aria-label="시작 메뉴" className="flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle mode="two-state" className="md:hidden" />
            <ThemeToggle compact className="hidden md:inline-flex" />
            <Link
              to="/login"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'min-h-11 px-3 sm:px-4',
              )}
            >
              로그인
            </Link>
            <Link
              to="/signup"
              className={cn(
                buttonVariants({ variant: 'default', size: 'sm' }),
                'min-h-11 px-3 sm:px-4',
              )}
            >
              회원가입
            </Link>
          </nav>
        </div>
      </header>

      <main
        ref={mainRef}
        id="landing-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl space-y-14 px-4 py-10 focus:outline-none sm:px-6 sm:py-16"
      >
        {/* Hero 섹션 */}
        <section
          aria-labelledby="landing-hero-heading"
          className="rounded-3xl border border-sage-border bg-surface p-6 shadow-xs sm:p-10"
        >
          <div className="max-w-3xl space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage px-3.5 py-1.5 text-sm font-semibold text-sage-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
              복약 알림 · 가족 공동 케어 · 식약처 DUR
            </span>

            <h1
              id="landing-hero-heading"
              className="text-[clamp(1.875rem,1.4rem+2vw,3rem)] leading-[1.2] font-extrabold tracking-tight text-foreground"
            >
              약과 사람을 잇는 가장 안전한 복약 관리
            </h1>

            <p className="max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              매일 챙겨야 하는 내 약부터 멀리 계신 부모님과 아이의 복약까지. 정시 알림과 원터치
              체크, 식약처 DUR 안전 점검, 병원·약국용 복약 리포트를 약이음 하나로 간편하게
              관리하세요.
            </p>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to="/signup"
                className={cn(
                  buttonVariants({ variant: 'default', size: 'lg' }),
                  'min-h-12 w-full sm:w-auto sm:min-w-44',
                )}
              >
                회원가입
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/login"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'min-h-12 w-full sm:w-auto sm:min-w-36',
                )}
              >
                로그인
              </Link>
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-3 border-t border-border-subtle pt-6 sm:grid-cols-3">
            <div className="rounded-2xl bg-subtle p-4">
              <dt className="text-sm font-medium text-muted-foreground">원터치 체크</dt>
              <dd className="mt-1 text-base font-bold text-foreground">
                오프라인에서도 끊김 없는 복약 기록
              </dd>
            </div>
            <div className="rounded-2xl bg-subtle p-4">
              <dt className="text-sm font-medium text-muted-foreground">안전 점검</dt>
              <dd className="mt-1 text-base font-bold text-foreground">
                식약처 DUR 금기·중복 성분 확인
              </dd>
            </div>
            <div className="rounded-2xl bg-subtle p-4">
              <dt className="text-sm font-medium text-muted-foreground">가족 연결</dt>
              <dd className="mt-1 text-base font-bold text-foreground">
                보호자 공동 관리 및 미복용 케어 알림
              </dd>
            </div>
          </dl>
        </section>

        {/* 핵심 가치 4대 기능 */}
        <section aria-labelledby="landing-features-heading" className="space-y-6">
          <div className="space-y-2">
            <h2
              id="landing-features-heading"
              className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
              약이음이 챙겨드리는 4가지 핵심 기능
            </h2>
            <p className="max-w-[60ch] text-base text-muted-foreground">
              복잡한 복약 스케줄과 가족 건강 관리를 누구나 읽기 쉽고 누르기 편한 화면으로
              설계했습니다.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {CORE_FEATURES.map(({ title, description, Icon, highlights }) => (
              <Card key={title} className="yakieum-scroll-reveal">
                <CardHeader className="space-y-3 pb-3">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-sage-border bg-sage text-icon-on-sage">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <CardTitle as="h3">{title}</CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <ul className="space-y-1.5 border-t border-border-subtle pt-3 text-sm font-medium text-foreground">
                    {highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-icon-brand"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* 3단계 시작 흐름 */}
        <section aria-labelledby="landing-steps-heading" className="space-y-6">
          <div className="space-y-2">
            <h2
              id="landing-steps-heading"
              className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
              3단계로 바로 시작하세요
            </h2>
            <p className="max-w-[60ch] text-base text-muted-foreground">
              별도 앱 스토어 설치 없이 웹과 홈 화면 앱(PWA)에서 바로 복약 관리를 시작할 수
              있습니다.
            </p>
          </div>

          <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {ONBOARDING_STEPS.map(({ step, title, description }) => (
              <li
                key={step}
                className="yakieum-scroll-reveal flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs sm:p-6"
              >
                <span className="inline-flex w-fit items-center rounded-full border border-sage-border bg-sage px-3 py-1 text-sm font-bold tabular-nums text-sage-foreground">
                  STEP {step}
                </span>
                <h3 className="text-xl font-bold tracking-tight text-foreground">{title}</h3>
                <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 하단 CTA */}
        <section aria-labelledby="landing-cta-heading" className="yakieum-scroll-reveal">
          <Card className="border-sage-border bg-sage/40">
            <CardContent className="flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-sage-foreground">
                  <FileText className="h-4 w-4 shrink-0 text-icon-on-sage" aria-hidden="true" />
                  <span>오늘 복약부터 차곡차곡 기록해 보세요</span>
                </div>
                <h2
                  id="landing-cta-heading"
                  className="text-2xl font-bold tracking-tight text-foreground"
                >
                  지금 약이음으로 안전한 복약 관리를 시작할까요?
                </h2>
              </div>

              <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row">
                <Link
                  to="/login"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'lg' }),
                    'min-h-12 w-full bg-surface sm:w-auto',
                  )}
                >
                  로그인
                </Link>
                <Link
                  to="/signup"
                  className={cn(
                    buttonVariants({ variant: 'default', size: 'lg' }),
                    'min-h-12 w-full sm:w-auto',
                  )}
                >
                  회원가입
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-surface/70 px-4 py-6 text-center text-sm text-muted-foreground">
        <p>약이음 (yakieum) · 가족과 함께 챙기는 안전한 복약 관리 서비스</p>
      </footer>
    </div>
  );
}
