import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dashboardService from '@/services/dashboard.service';
import { formatIsoTime } from '@/services/intake.service';
import { FamilyDashboardSection } from './FamilyDashboardSection';

describe('FamilyDashboardSection 가족 전체 오늘 복약 대시보드', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('전체 집계와 프로필별 진행률·다음 예정 시각·잔여 부족 약물 수를 표시하고 클릭 시 프로필을 전환한다', async () => {
    vi.spyOn(dashboardService, 'getFamilyTodayDashboard').mockResolvedValue({
      date: '2026-11-19',
      totalProfiles: 2,
      totalPendingCount: 3,
      totalMissedCount: 1,
      unreadNotificationCount: 2,
      profiles: [
        {
          profileId: 10,
          profileName: '홍길동',
          relationship: 'SELF',
          profileImageUrl: null,
          accessRole: 'OWNER',
          totalCount: 3,
          takenCount: 2,
          pendingCount: 1,
          snoozedCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 66.7,
          nextPendingTime: '2026-11-19T19:30:00+09:00',
          lowStockMedicationCount: 0,
        },
        {
          profileId: 12,
          profileName: '어머니',
          relationship: 'PARENT',
          profileImageUrl: 'https://media.ttagyulab.com/profiles/12/mother.jpg',
          accessRole: 'CAREGIVER_EDITOR',
          totalCount: 4,
          takenCount: 1,
          pendingCount: 2,
          snoozedCount: 0,
          missedCount: 1,
          skippedCount: 0,
          adherenceRate: 25.0,
          nextPendingTime: '19:00:00',
          lowStockMedicationCount: 1,
        },
      ],
    });

    const onSelectProfile = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <FamilyDashboardSection selectedProfileId={10} onSelectProfile={onSelectProfile} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('전체 프로필 오늘 복약 대시보드')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: '전체 프로필 오늘 복약 대시보드' }),
    ).toBeInTheDocument();
    const header = screen.getByTestId('family-dashboard-header');
    expect(header).toHaveClass('flex-col');
    expect(header).toHaveClass('sm:flex-row');
    expect(screen.getByText('예정·대기 3건')).toBeInTheDocument();
    expect(screen.getByText('미복용 1건')).toBeInTheDocument();
    expect(screen.getByText('미읽음 2건')).toBeInTheDocument();
    expect(screen.getByText('잔여 부족 1건')).toBeInTheDocument();
    expect(screen.getByText('다음 19:30')).toBeInTheDocument();
    expect(screen.getByText('다음 19:00')).toBeInTheDocument();
    expect(screen.queryByText('다음 19:00:00')).not.toBeInTheDocument();

    const motherName = screen.getByText('어머니');
    expect(motherName).toHaveClass('min-w-0', 'max-w-full', 'break-words');
    expect(screen.getByTestId('profile-avatar-fallback')).toHaveTextContent('홍');
    const motherAvatar = document.querySelector(
      'img[src="https://media.ttagyulab.com/profiles/12/mother.jpg"]',
    );
    expect(motherAvatar).not.toBeNull();
    expect(motherAvatar).toHaveAttribute('loading', 'lazy');

    const motherButton = screen.getByRole('button', { name: /어머니/ });
    fireEvent.click(motherButton);
    expect(onSelectProfile).toHaveBeenCalledWith(12);
  });

  it('formatIsoTime이 ISO 일시와 HH:mm:ss 단축 시각을 모두 HH:mm으로 정규화한다', () => {
    expect(formatIsoTime('19:00:00')).toBe('19:00');
    expect(formatIsoTime('08:05:30.123')).toBe('08:05');
    expect(formatIsoTime('07:30')).toBe('07:30');
    expect(formatIsoTime('2026-11-19T19:30:00+09:00')).toBe('19:30');
    expect(formatIsoTime(null)).toBe('');
  });
});
