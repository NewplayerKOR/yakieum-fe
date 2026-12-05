import { ArrowLeft, FileText, Pill } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  LEGAL_DOCUMENTS,
  SIGNUP_LEGAL_DOCUMENT_ORDER,
  type LegalDocumentId,
} from '@/data/legal-documents';
import { cn } from '@/lib/utils';

interface LegalPageProps {
  documentId: LegalDocumentId;
}

const LEGAL_ROUTE_MAP: Record<LegalDocumentId, string> = {
  terms: '/terms',
  privacy: '/privacy',
  healthData: '/privacy#health-data',
};

/**
 * 비로그인·로그인 사용자 모두 열람할 수 있는 약관 및 개인정보처리방침 공개 페이지 (`/terms`, `/privacy`).
 */
export function LegalPage({ documentId }: LegalPageProps) {
  const navigate = useNavigate();
  const primaryDoc = LEGAL_DOCUMENTS[documentId];
  const secondaryHealthDoc = documentId === 'privacy' ? LEGAL_DOCUMENTS.healthData : null;

  return (
    <div className="min-h-dvh bg-canvas text-foreground">
      <a
        href="#legal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-xl focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg"
      >
        본문으로 건너뛰기
      </a>

      <header className="safe-header-padding sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-1 text-xl font-bold tracking-tight text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Pill className="h-6 w-6 shrink-0 text-icon-brand" aria-hidden="true" />
              <span>약이음</span>
            </Link>
            <span className="hidden text-sm font-medium text-muted-foreground sm:inline">
              약관 및 개인정보 보호 안내
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle mode="two-state" className="md:hidden" />
            <ThemeToggle compact className="hidden md:inline-flex" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (window.history.length > 1) {
                  void navigate(-1);
                } else {
                  void navigate('/');
                }
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              돌아가기
            </Button>
          </div>
        </div>
      </header>

      <main
        id="legal-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1440px] px-4 py-8 focus:outline-none sm:px-6 lg:px-10 lg:py-12"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          {/* 데스크톱 좌측 문서 전환 및 목차 레일 */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:col-span-4 lg:self-start xl:col-span-3">
            <nav aria-label="법적 문서 선택" className="flex gap-2 lg:flex-col">
              <Link
                to={LEGAL_ROUTE_MAP.terms}
                aria-current={documentId === 'terms' ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-12 flex-1 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors lg:flex-initial lg:text-base',
                  documentId === 'terms'
                    ? 'border-sage-border bg-sage text-sage-foreground'
                    : 'border-border-subtle bg-surface text-muted-foreground hover:bg-subtle hover:text-foreground',
                )}
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>서비스 이용약관</span>
              </Link>
              <Link
                to={LEGAL_ROUTE_MAP.privacy}
                aria-current={documentId === 'privacy' ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-12 flex-1 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors lg:flex-initial lg:text-base',
                  documentId === 'privacy'
                    ? 'border-sage-border bg-sage text-sage-foreground'
                    : 'border-border-subtle bg-surface text-muted-foreground hover:bg-subtle hover:text-foreground',
                )}
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>개인정보처리방침</span>
              </Link>
            </nav>

            <div className="hidden rounded-2xl border border-border-subtle bg-surface p-5 lg:block">
              <p className="text-sm font-bold text-foreground">문서 목차</p>
              <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
                {primaryDoc.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="block rounded-lg py-1 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {section.heading}
                    </a>
                  </li>
                ))}
                {secondaryHealthDoc && (
                  <li className="border-t border-border-subtle pt-2">
                    <a
                      href="#health-data"
                      className="block rounded-lg py-1 font-semibold text-primary hover:underline"
                    >
                      민감정보(건강·복약 정보) 처리 안내
                    </a>
                  </li>
                )}
              </ol>
            </div>
          </aside>

          {/* 우측 문서 본문 */}
          <article className="space-y-8 lg:col-span-8 xl:col-span-9">
            <div className="space-y-3 border-b border-border-subtle pb-6">
              <p className="text-sm font-semibold text-primary">
                {primaryDoc.version} · 시행일 {primaryDoc.effectiveDate}
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                {primaryDoc.title}
              </h1>
              <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground lg:text-lg">
                {primaryDoc.summary}
              </p>
            </div>

            <div className="space-y-8 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-8 lg:p-10">
              {primaryDoc.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="max-w-[68ch] space-y-3"
                >
                  <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl lg:text-2xl">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((paragraph, index) => (
                    <p
                      key={`${section.id}-p-${index}`}
                      className="text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]">
                      {section.bullets.map((bullet, index) => (
                        <li key={`${section.id}-b-${index}`}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {secondaryHealthDoc && (
              <section
                id="health-data"
                aria-labelledby="legal-health-heading"
                className="space-y-6 rounded-2xl border border-sage-border bg-surface p-5 sm:p-8 lg:p-10"
              >
                <div className="space-y-2 border-b border-border-subtle pb-4">
                  <p className="text-sm font-semibold text-primary">
                    {secondaryHealthDoc.version} · 시행일 {secondaryHealthDoc.effectiveDate}
                  </p>
                  <h2
                    id="legal-health-heading"
                    className="text-xl font-bold tracking-tight text-foreground sm:text-2xl lg:text-3xl"
                  >
                    {secondaryHealthDoc.title}
                  </h2>
                  <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]">
                    {secondaryHealthDoc.summary}
                  </p>
                </div>

                {secondaryHealthDoc.sections.map((section) => (
                  <div key={section.id} id={section.id} className="max-w-[68ch] space-y-3">
                    <h3 className="text-lg font-bold text-foreground lg:text-xl">
                      {section.heading}
                    </h3>
                    {section.paragraphs.map((paragraph, index) => (
                      <p
                        key={`${section.id}-p-${index}`}
                        className="text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]"
                      >
                        {paragraph}
                      </p>
                    ))}
                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground lg:text-[1.0625rem]">
                        {section.bullets.map((bullet, index) => (
                          <li key={`${section.id}-b-${index}`}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-subtle/60 px-5 py-4">
              <p className="text-sm text-muted-foreground">
                필수 동의 대상 {SIGNUP_LEGAL_DOCUMENT_ORDER.length}종 문서를 상시 공개합니다.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link to="/signup" className={buttonVariants({ variant: 'default', size: 'sm' })}>
                  회원가입으로 이동
                </Link>
                <Link to="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  홈으로 이동
                </Link>
              </div>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
}
