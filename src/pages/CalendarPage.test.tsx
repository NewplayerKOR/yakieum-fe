import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/lib/auth';
import * as authService from '@/services/auth.service';
import * as intakeService from '@/services/intake.service';
import * as profileService from '@/services/profile.service';
import * as statisticsService from '@/services/statistics.service';
import * as userService from '@/services/user.service';
import { CalendarPage } from './CalendarPage';

function renderCalendarPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <CalendarPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('CalendarPage 월간 복약 캘린더 및 순응도 통계', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    localStorage.setItem('phill-log-active-profile-id', '12');

    vi.spyOn(statisticsService, 'getLocalCalendarAnchor').mockReturnValue({
      year: 2026,
      month: 11,
      todayKey: '2026-11-13',
    });

    vi.spyOn(authService, 'refreshSession').mockResolvedValue({
      accessToken: 'token-1',
      accessTokenExpiresIn: 3600,
    });
    vi.spyOn(userService, 'getMyInfo').mockResolvedValue({
      userId: 1,
      email: 'user@phillog.com',
      name: '홍길동',
      authProvider: 'LOCAL',
      pushEnabled: true,
      timezone: 'Asia/Seoul',
      createdAt: '2026-11-13T09:00:00+09:00',
    });
    vi.spyOn(profileService, 'getProfiles').mockResolvedValue([
      {
        profileId: 12,
        name: '어머니',
        relationship: 'PARENT',
        birthDate: '1952-03-10',
        ageGroupWarningTarget: 'SENIOR',
        pregnantOrNursing: false,
        myRole: 'OWNER',
        isShared: false,
        activeMedicationCount: 2,
      },
    ]);
    vi.spyOn(profileService, 'getProfile').mockResolvedValue({
      profileId: 12,
      ownerUserId: 1,
      name: '어머니',
      relationship: 'PARENT',
      birthDate: '1952-03-10',
      age: 74,
      ageGroupWarningTarget: 'SENIOR',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      allergyMemo: null,
      morningSlotTime: '08:00:00',
      lunchSlotTime: '12:30:00',
      dinnerSlotTime: '18:30:00',
      bedtimeSlotTime: '22:30:00',
      missedThresholdMinutes: 120,
      myRole: 'OWNER',
    });
  });

  it('4가지 dailyBadge를 렌더링하고 날짜 선택 시 해당 날짜 복약 내역을 조회한다', async () => {
    const calendarSpy = vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [
        {
          date: '2026-11-01',
          totalCount: 3,
          takenCount: 3,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 100,
          dailyBadge: 'ALL_TAKEN',
        },
        {
          date: '2026-11-02',
          totalCount: 3,
          takenCount: 2,
          missedCount: 1,
          skippedCount: 0,
          adherenceRate: 66.7,
          dailyBadge: 'HAS_MISSED',
        },
        {
          date: '2026-11-03',
          totalCount: 2,
          takenCount: 1,
          missedCount: 0,
          skippedCount: 1,
          adherenceRate: 50,
          dailyBadge: 'PARTIAL',
        },
        {
          date: '2026-11-04',
          totalCount: 0,
          takenCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 0,
          dailyBadge: 'NONE',
        },
      ],
    });

    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 92.5,
      totalScheduledCount: 27,
      takenCount: 25,
      missedCount: 1,
      skippedCount: 1,
      byMedication: [
        {
          medicationId: 201,
          displayName: '해열진통제 (타이레놀 500mg)',
          groupName: '상비약',
          totalCount: 9,
          takenCount: 9,
          missedCount: 0,
          adherenceRate: 100.0,
        },
      ],
    });

    const intakeSpy = vi
      .spyOn(intakeService, 'getIntakeLogs')
      .mockImplementation(async (_profileId, date) => ({
        profileId: 12,
        profileName: '어머니',
        date: date ?? '2026-11-13',
        summary: {
          totalCount: date === '2026-11-02' ? 1 : 0,
          takenCount: 0,
          pendingCount: 0,
          snoozedCount: 0,
          skippedCount: 0,
          missedCount: date === '2026-11-02' ? 1 : 0,
        },
        logs:
          date === '2026-11-02'
            ? [
                {
                  logId: 2001,
                  scheduleId: 301,
                  medicationId: 201,
                  medicationDisplayName: '해열진통제 (타이레놀 500mg)',
                  dosageAmount: 1,
                  dosageUnit: 'TABLET',
                  timeSlot: 'MORNING',
                  mealTiming: 'AFTER_MEAL',
                  scheduledDateTime: '2026-11-02T08:30:00+09:00',
                  status: 'MISSED',
                  actualTakenAt: null,
                  checkedByUserName: null,
                  snoozeCount: 0,
                  nextSnoozeAt: null,
                  note: null,
                },
              ]
            : [],
      }));

    renderCalendarPage();

    expect(
      await screen.findByRole('button', { name: '2026년 11월 1일, 전체 완료, 3/3건' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '2026년 11월 2일, 미복용 있음, 2/3건' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '2026년 11월 3일, 일부 복용/예정, 1/2건' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '2026년 11월 4일, 예정 없음' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: '2026년 11월 2일, 미복용 있음, 2/3건' }),
    );

    await waitFor(() => {
      expect(intakeSpy).toHaveBeenCalledWith(12, '2026-11-02');
    });
    expect(screen.getAllByText('해열진통제 (타이레놀 500mg)').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('상비약')).toBeInTheDocument();
    expect(screen.getByText('92.5%')).toBeInTheDocument();
    expect(screen.getByText('100.0%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '이전 달' }));
    await waitFor(() => {
      expect(calendarSpy).toHaveBeenCalledWith(12, 2026, 10);
    });
  });

  it('기간 프리셋(최근 7일) 선택 시 순응도 통계 API를 해당 기간으로 재조회한다', async () => {
    vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [],
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 0,
        takenCount: 0,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [],
    });
    const statsSpy = vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-07',
      endDate: '2026-11-13',
      overallAdherenceRate: 85.0,
      totalScheduledCount: 20,
      takenCount: 17,
      missedCount: 2,
      skippedCount: 1,
      byMedication: [],
    });

    renderCalendarPage();

    await screen.findByText('85.0%');
    expect(statsSpy).toHaveBeenCalledWith(12, '2026-11-01', '2026-11-30');

    fireEvent.click(screen.getByRole('button', { name: '최근 7일' }));

    await waitFor(() => {
      expect(statsSpy).toHaveBeenCalledWith(12, '2026-11-07', '2026-11-13');
    });
  });
});
