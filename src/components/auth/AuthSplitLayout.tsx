import { BellRing, Pill, ShieldCheck, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useOptionalTheme } from '@/lib/theme';

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  /** 데스크톱 좌측 브랜드 패널 보조 문구 */
  asideHeadline?: string;
  asideDescription?: string;
  children: ReactNode;
}

const AUTH_BRAND_HIGHLIGHTS = [
  {
    Icon: BellRing,
    title: '정시 복약 알림 · 원터치 체크',
    description: '생활 리듬에 맞춰 알림을 받고 탭 한 번으로 복약 여부를 기록합니다.',
  },
  {
    Icon: ShieldCheck,
    title: '식약처 DUR 안전 점검',
    description: '병용금기·임부금기·고령자 주의와 중복 성분을 자동으로 안내합니다.',
  },
  {
    Icon: Users,
    title: '가족 · 보호자 공동 케어',
    description: '부모님과 자녀의 복약 현황을 초대 코드로 안전하게 함께 관리합니다.',
  },
] as const;

/**
 * 인증 화면(로그인·회원가입·비밀번호 찾기/재설정)용 반응형 셸.
 * - 모바일(< lg): 단일 컬럼 집중 폼 레이아웃
 * - 데스크톱(>= lg): 좌측 브랜드/신뢰 요약 패널 + 우측 여유로운 폼 워크스페이스 2단 Split 레이아웃
 */
export function AuthSplitLayout({
  title,
  subtitle,
  asideHeadline = '약과 사람을 잇는\n안전한 복약 관리',
  asideDescription = '내 약부터 부모님과 아이의 복약까지, 정시 알림과 식약처 DUR 안전 점검을 한 화면에서 이어갑니다.',
  children,
}: AuthSplitLayoutProps) {
  const themeCtx = useOptionalTheme();

  return (
    <main className="safe-viewport-padding flex min-h-dvh flex-col justify-center bg-canvas">
      <div className="mx-auto w-full max-w-md lg:grid lg:max-w-6xl lg:grid-cols-12 lg:items-center lg:gap-12 xl:gap-16">
        {/* 데스크톱 좌측 브랜드·가치 요약 패널 */}
        <aside
          aria-label="약이음 서비스 안내"
          className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:gap-8 lg:rounded-3xl lg:border lg:border-sage-border lg:bg-surface lg:p-10 lg:shadow-xs"
        >
          <div className="space-y-8">
            <div className="flex items-center justify-between gap-3">
              <Link
                to="/"
                className="inline-flex min-h-11 items-center gap-2.5 rounded-xl px-1 text-2xl font-bold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sage text-icon-on-sage">
                  <Pill className="h-6 w-6" aria-hidden="true" />
                </span>
                <span>약이음</span>
              </Link>
              {themeCtx && <ThemeToggle compact />}
            </div>

            <div className="space-y-3">
              <p className="whitespace-pre-line text-3xl leading-tight font-extrabold tracking-tight text-foreground xl:text-[2.125rem]">
                {asideHeadline}
              </p>
              <p className="text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]">
                {asideDescription}
              </p>
            </div>

            <ul className="space-y-4 border-t border-border-subtle pt-6">
              {AUTH_BRAND_HIGHLIGHTS.map(({ Icon, title: itemTitle, description }) => (
                <li key={itemTitle} className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sage-border bg-sage text-icon-on-sage">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-base font-bold text-foreground">{itemTitle}</p>
                    <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5 text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                to="/terms"
                className="font-medium hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                이용약관
              </Link>
              <Link
                to="/privacy"
                className="font-medium hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                개인정보처리방침
              </Link>
            </div>
            <Link
              to="/"
              className="font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              서비스 소개
            </Link>
          </div>
        </aside>

        {/* 우측(모바일 전체) 인증 폼 영역 */}
        <div className="w-full space-y-6 lg:col-span-7 lg:mx-auto lg:max-w-xl">
          <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage text-icon-on-sage lg:hidden">
              <Pill className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground lg:text-base">{subtitle}</p>
          </div>

          {children}

          {/* 모바일 하단 약관·개인정보처리방침 링크 */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground lg:hidden">
            <Link
              to="/terms"
              className="touch-target-expand inline-flex items-center rounded hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              이용약관
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/privacy"
              className="touch-target-expand inline-flex items-center rounded hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              개인정보처리방침
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
