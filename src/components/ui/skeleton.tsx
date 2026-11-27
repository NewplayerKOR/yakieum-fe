import type { HTMLAttributes, ReactNode } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type SkeletonProps = HTMLAttributes<HTMLDivElement>;

/**
 * 공용 Shimmer 스켈레톤 블록.
 * `prefers-reduced-motion: no-preference`에서만 Compositor 전용 쉬머를 재생하고,
 * `prefers-reduced-motion: reduce`에서는 정적 음영으로 표시한다.
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="skeleton-block"
      className={cn('yakieum-skeleton rounded-lg', className)}
      {...props}
    />
  );
}

export interface SkeletonRegionProps {
  label: string;
  className?: string;
  children: ReactNode;
}

/** 스크린리더 안내(`sr-only` + `aria-busy="true"`)를 동반하는 접근성 스켈레톤 컨테이너 */
export function SkeletonRegion({ label, className, children }: SkeletonRegionProps) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** 인증 초기화·프로필 초기 대기용 전체 화면 스켈레톤 */
export function PageInitSkeleton({ label = '로그인 상태를 확인하는 중...' }: { label?: string }) {
  return (
    <main className="safe-viewport-padding flex min-h-dvh items-center justify-center bg-canvas">
      <SkeletonRegion label={label} className="w-full max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-44 sm:w-64" />
              <Skeleton className="h-4 w-32 sm:w-48" />
            </div>
          </div>
          <Skeleton className="h-10 w-24 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card>
            <CardContent className="space-y-3 py-5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <Skeleton className="h-4 w-48" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3 py-5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-2.5 w-full rounded-full" />
              <Skeleton className="h-4 w-44" />
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardContent className="space-y-3 py-6">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </CardContent>
        </Card>
      </SkeletonRegion>
    </main>
  );
}

/** 가족 대시보드 2열 프로필 카드 스켈레톤 */
export function DashboardCardsSkeleton({
  label = '전체 프로필 오늘 복약 현황을 불러오는 중...',
}: {
  label?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <SkeletonRegion label={label} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-border-subtle bg-subtle/50 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-5 w-24" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-12" />
                </div>
                <Skeleton className="h-2.5 w-full rounded-full" />
                <Skeleton className="h-4 w-40" />
              </div>
            ))}
          </div>
        </SkeletonRegion>
      </CardHeader>
    </Card>
  );
}

/** 복약 체크리스트 카드 목록 스켈레톤 */
export function IntakeChecklistSkeleton({
  label = '오늘의 복약 일정을 불러오는 중입니다...',
  count = 3,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-3">
      {Array.from({ length: count }, (_, idx) => (
        <Card key={idx}>
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <Skeleton className="h-12 w-16 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-6 w-48 max-w-full" />
                <Skeleton className="h-4 w-36 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-12 w-full rounded-xl sm:w-36" />
          </CardContent>
        </Card>
      ))}
    </SkeletonRegion>
  );
}

/** 월간 캘린더 7×5 그리드 스켈레톤 */
export function CalendarGridSkeleton({
  label = '월간 복약 현황을 불러오는 중입니다...',
}: {
  label?: string;
}) {
  return (
    <SkeletonRegion label={label} className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {Array.from({ length: 35 }, (_, idx) => (
        <div
          key={idx}
          className="flex min-h-14 flex-col items-center justify-between rounded-xl border border-border-subtle bg-subtle/40 p-1.5 sm:min-h-16 sm:p-2"
        >
          <Skeleton className="h-5 w-5 rounded-full" />
          <Skeleton className="h-3 w-8" />
          <Skeleton className="h-2.5 w-6" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** 범용 카드/항목 목록 스켈레톤 */
export function CardListSkeleton({
  label = '목록을 불러오는 중입니다...',
  count = 3,
  compact = false,
}: {
  label?: string;
  count?: number;
  compact?: boolean;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-3">
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className={cn(
            'rounded-2xl border border-border-subtle bg-surface',
            compact ? 'p-3.5' : 'p-5',
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-5 w-40 max-w-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-10 w-18 rounded-xl" />
              <Skeleton className="h-10 w-18 rounded-xl" />
            </div>
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** 알림 드로어 목록 스켈레톤 */
export function NotificationListSkeleton({
  label = '알림 이력을 불러오는 중입니다...',
  count = 4,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-2.5 py-2">
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="space-y-2 rounded-xl border border-border-subtle bg-subtle/40 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

/** 설정 폼 영역 스켈레톤 */
export function SettingsFormSkeleton({
  label = '설정 정보를 불러오는 중...',
  fields = 3,
}: {
  label?: string;
  fields?: number;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-4">
      {Array.from({ length: fields }, (_, idx) => (
        <div key={idx} className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ))}
      <Skeleton className="h-11 w-36 rounded-xl" />
    </SkeletonRegion>
  );
}

/** 복약 리포트 문서 스켈레톤 */
export function ReportSkeleton({
  label = '복약 리포트를 생성하는 중입니다...',
}: {
  label?: string;
}) {
  return (
    <Card>
      <CardContent className="py-6">
        <SkeletonRegion label={label} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
            <div className="space-y-2">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-4 w-60 max-w-full" />
            </div>
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        </SkeletonRegion>
      </CardContent>
    </Card>
  );
}

/** 기간별 순응도 통계 섹션 스켈레톤 */
export function AdherenceStatsSkeleton({
  label = '복약 순응도 통계를 불러오는 중입니다...',
}: {
  label?: string;
}) {
  return (
    <SkeletonRegion label={label} className="space-y-4 py-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="space-y-2 rounded-xl bg-subtle p-3">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-7 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="h-3 w-full rounded-full" />
      <div className="space-y-2.5">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
    </SkeletonRegion>
  );
}
