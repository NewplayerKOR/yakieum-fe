import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AdherenceStatsSkeleton,
  CalendarGridSkeleton,
  CardListSkeleton,
  DashboardCardsSkeleton,
  IntakeChecklistSkeleton,
  NotificationListSkeleton,
  PageInitSkeleton,
  ReportSkeleton,
  SettingsFormSkeleton,
  Skeleton,
  SkeletonRegion,
} from './skeleton';

describe('Skeleton 공용 Shimmer 스켈레톤 컴포넌트', () => {
  it('기본 Skeleton은 aria-hidden과 yakieum-skeleton 클래스를 적용한다', () => {
    render(<Skeleton className="h-6 w-32" />);
    const el = screen.getByTestId('skeleton-block');
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveClass('yakieum-skeleton', 'h-6', 'w-32');
  });

  it('SkeletonRegion은 role="status", aria-busy="true" 및 스크린리더용 sr-only 안내를 제공한다', () => {
    render(
      <SkeletonRegion label="테스트 목록 불러오는 중">
        <Skeleton className="h-4 w-20" />
      </SkeletonRegion>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('테스트 목록 불러오는 중')).toHaveClass('sr-only');
  });

  it('모든 레이아웃 프리셋이 접근성 상태 영역과 스켈레톤 블록을 렌더링한다', () => {
    const presets = [
      <PageInitSkeleton key="page" label="인증 확인 중" />,
      <DashboardCardsSkeleton key="dash" label="대시보드 로딩" />,
      <IntakeChecklistSkeleton key="intake" label="체크리스트 로딩" />,
      <CalendarGridSkeleton key="cal" label="달력 로딩" />,
      <CardListSkeleton key="list" label="목록 로딩" />,
      <NotificationListSkeleton key="noti" label="알림 로딩" />,
      <SettingsFormSkeleton key="settings" label="설정 로딩" />,
      <ReportSkeleton key="report" label="리포트 로딩" />,
      <AdherenceStatsSkeleton key="stats" label="통계 로딩" />,
    ];

    render(<div>{presets}</div>);
    const statuses = screen.getAllByRole('status');
    expect(statuses).toHaveLength(presets.length);
    for (const status of statuses) {
      expect(status).toHaveAttribute('aria-busy', 'true');
    }
    expect(screen.getAllByTestId('skeleton-block').length).toBeGreaterThan(40);
  });
});
