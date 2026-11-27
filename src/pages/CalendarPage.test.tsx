import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROFILE_STORAGE_KEY, AuthProvider } from '@/lib/auth';
import {
  OFFLINE_QUEUED_BADGE_TEXT,
  clearOfflineIntakeQueue,
  readOfflineIntakeQueue,
} from '@/lib/offline-intake-queue';
import * as authService from '@/services/auth.service';
import * as intakeService from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import * as profileService from '@/services/profile.service';
import * as statisticsService from '@/services/statistics.service';
import * as userService from '@/services/user.service';
import { CalendarPage } from './CalendarPage';

function renderCalendarPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <CalendarPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return { ...view, queryClient, invalidateSpy };
}

describe('CalendarPage 월간 복약 캘린더 및 순응도 통계', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearOfflineIntakeQueue();
    localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, '12');
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);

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
      email: 'user@yakieum.com',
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
                  medicationGroupName: null,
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
    const calendarGrid = screen.getByRole('group', { name: '월간 복약 날짜 목록' });
    expect(calendarGrid).toHaveClass('gap-0.5', 'sm:gap-1.5');
    expect(calendarGrid.parentElement).toHaveClass('px-2', 'sm:px-6');

    const todayButton = screen.getByRole('button', { name: '2026년 11월 13일, 오늘, 예정 없음' });
    expect(todayButton).toHaveAttribute('aria-current', 'date');
    expect(todayButton).toHaveAttribute('data-calendar-today', 'true');
    expect(screen.getAllByText('✓').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('!').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('•').length).toBeGreaterThanOrEqual(1);

    const overallProgress = screen.getByRole('progressbar', { name: '전체 복약 순응도' });
    expect(overallProgress.tagName).toBe('PROGRESS');
    expect(overallProgress).toHaveAttribute('value', '92.5');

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

  it('SelectedDateLogsCard에서 medicationGroupName 배지·복용 목적·품목구분·낱알 이미지를 표시한다', async () => {
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([
      {
        medicationId: 211,
        profileId: 12,
        drugInfo: {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '코싹정',
          etcOtcName: '전문의약품',
          itemImageUrl: 'https://nedrug.mfds.go.kr/img/pill-cossak.jpg',
        },
        displayName: '코싹정',
        groupName: '비염약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 30,
        remainingQuantity: 20,
        lowStockWarning: false,
        instructionsMemo: '콧물 심할 때 복용',
        active: true,
        warnings: [],
      },
    ]);
    vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [],
    });
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 100,
      totalScheduledCount: 1,
      takenCount: 1,
      missedCount: 0,
      skippedCount: 0,
      byMedication: [],
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 1,
        takenCount: 1,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 2011,
          scheduleId: 311,
          medicationId: 211,
          medicationDisplayName: '코싹정',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T08:30:00+09:00',
          status: 'TAKEN',
          actualTakenAt: '2026-11-13T08:35:00+09:00',
          checkedByUserName: '홍길동',
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });

    renderCalendarPage();

    expect(await screen.findByText('코싹정')).toBeInTheDocument();
    expect(screen.getByText('비염약')).toBeInTheDocument();
    expect(screen.getByText('전문의약품')).toBeInTheDocument();
    expect(screen.getByText('복용 목적: 콧물 심할 때 복용')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '코싹정' })).toHaveAttribute(
      'src',
      'https://nedrug.mfds.go.kr/img/pill-cossak.jpg',
    );
  });

  afterEach(() => {
    clearOfflineIntakeQueue();
    localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('SelectedDateLogsCard에서 오프라인 체크 시 낙관적 요약 갱신·임시 저장 배지 표시 후 focus 복귀 시 자동 동기화한다', async () => {
    vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [],
    });
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 0,
      totalScheduledCount: 1,
      takenCount: 0,
      missedCount: 1,
      skippedCount: 0,
      byMedication: [],
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 1,
        takenCount: 0,
        pendingCount: 0,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 1,
      },
      logs: [
        {
          logId: 2021,
          scheduleId: 321,
          medicationId: 221,
          medicationDisplayName: '감기약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'DINNER',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T18:00:00+09:00',
          status: 'MISSED',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockResolvedValue({
        logId: 2021,
        previousStatus: 'MISSED',
        currentStatus: 'TAKEN',
        actualTakenAt: '2026-11-13T19:00:00+09:00',
        checkedByUserId: 1,
        checkedByUserName: '홍길동',
        medicationRemainingQuantity: 5,
        lowStockWarning: false,
      });

    renderCalendarPage();

    expect(await screen.findByText('감기약')).toBeInTheDocument();
    expect(
      screen.getByText('총 1건 중 0건 복용 완료 · 미복용 1건 · 건너뜀 0건'),
    ).toBeInTheDocument();
    const markTakenButton = await screen.findByRole('button', { name: '먹었어요' });

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    fireEvent.click(markTakenButton);

    expect(await screen.findByText(OFFLINE_QUEUED_BADGE_TEXT)).toBeInTheDocument();
    expect(
      screen.getByText('총 1건 중 1건 복용 완료 · 미복용 0건 · 건너뜀 0건'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('오프라인 임시 저장 1건 · 연결 복구 시 자동 반영됩니다.'),
    ).toBeInTheDocument();
    expect(readOfflineIntakeQueue()).toHaveLength(1);
    expect(readOfflineIntakeQueue()[0]?.userId).toBe(1);

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    window.dispatchEvent(new Event('focus'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 2021, {
        status: 'TAKEN',
        actualTakenAt: expect.any(String),
      });
      expect(readOfflineIntakeQueue()).toHaveLength(0);
    });
  });

  it('전 시간대 미복용이 0건(100% 달성)일 때는 weakestTimeSlot이 내려오더라도 취약 시간대·집중 관리 필요 경고를 숨기고 100% 달성 격려 배너를 표시한다', async () => {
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
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 100.0,
      totalScheduledCount: 14,
      takenCount: 14,
      missedCount: 0,
      skippedCount: 0,
      byMedication: [],
    });
    vi.spyOn(statisticsService, 'getAdherenceInsights').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currentStreakDays: 7,
      longestStreakDays: 7,
      weakestTimeSlot: 'MORNING',
      byTimeSlot: [
        {
          timeSlot: 'MORNING',
          totalCount: 7,
          takenCount: 7,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 100.0,
          missRate: 0.0,
        },
        {
          timeSlot: 'DINNER',
          totalCount: 7,
          takenCount: 7,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 100.0,
          missRate: 0.0,
        },
      ],
    });

    renderCalendarPage();

    expect(
      await screen.findByText(
        '모든 시간대에서 복약을 100% 달성하고 있습니다! 현재 복약 습관을 유지해 보세요.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/취약 시간대:/)).not.toBeInTheDocument();
    expect(screen.queryByText('집중 관리 필요')).not.toBeInTheDocument();
  });

  it('캘린더 선택 날짜 복약 체크 시 응답 전 0ms로 내역과 월간 달력 배지를 갱신하고, 서버 500 실패 시 롤백한다', async () => {
    vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [
        {
          date: '2026-11-13',
          totalCount: 1,
          takenCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 0,
          dailyBadge: 'PARTIAL',
        },
      ],
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 1,
        takenCount: 0,
        pendingCount: 1,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 7701,
          scheduleId: 1,
          medicationId: 201,
          medicationDisplayName: '캘린더 테스트약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T08:00:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 0,
      totalScheduledCount: 1,
      takenCount: 0,
      missedCount: 0,
      skippedCount: 0,
      byMedication: [],
    });
    vi.spyOn(statisticsService, 'getAdherenceInsights').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currentStreakDays: 0,
      longestStreakDays: 0,
      weakestTimeSlot: null,
      byTimeSlot: [],
    });

    let rejectPatch: (reason?: unknown) => void = () => {};
    vi.spyOn(intakeService, 'updateIntakeStatus').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectPatch = reject;
        }),
    );

    renderCalendarPage();

    expect(await screen.findByText('캘린더 테스트약')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /2026년 11월 13일.*일부 복용\/예정, 0\/1건/ }),
    ).toBeInTheDocument();

    // 0ms 낙관적 반영: 복용 취소 버튼 전환 + 월간 달력 셀 전체 완료(1/1건) 갱신
    fireEvent.click(await screen.findByRole('button', { name: '먹었어요' }));

    expect(await screen.findByRole('button', { name: '복용 취소' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /2026년 11월 13일.*전체 완료, 1\/1건/ }),
    ).toBeInTheDocument();

    // 서버 500 실패 시 원복 확인
    rejectPatch(new Error('서버 오류 500'));

    expect(await screen.findByRole('button', { name: '먹었어요' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /2026년 11월 13일.*일부 복용\/예정, 0\/1건/ }),
    ).toBeInTheDocument();
  });

  it('캘린더 복약 내역에서 2건 동시 연속 클릭 시 타 버튼 비잠금·0ms 반영되고, 1건 500 실패 시 실패 logId만 개별 롤백하며 최종 완료 시 1회만 무효화한다', async () => {
    vi.spyOn(statisticsService, 'getMonthlyCalendar').mockResolvedValue({
      profileId: 12,
      year: 2026,
      month: 11,
      days: [
        {
          date: '2026-11-13',
          totalCount: 2,
          takenCount: 0,
          missedCount: 0,
          skippedCount: 0,
          adherenceRate: 0,
          dailyBadge: 'PARTIAL',
        },
      ],
    });
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue({
      profileId: 12,
      profileName: '어머니',
      date: '2026-11-13',
      summary: {
        totalCount: 2,
        takenCount: 0,
        pendingCount: 2,
        snoozedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      },
      logs: [
        {
          logId: 7801,
          scheduleId: 1,
          medicationId: 201,
          medicationDisplayName: '아침 혈압약',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T08:00:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
        {
          logId: 7802,
          scheduleId: 2,
          medicationId: 202,
          medicationDisplayName: '아침 비타민',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'CAPSULE',
          timeSlot: 'MORNING',
          mealTiming: 'AFTER_MEAL',
          scheduledDateTime: '2026-11-13T08:30:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ],
    });
    vi.spyOn(statisticsService, 'getAdherenceStatistics').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      overallAdherenceRate: 0,
      totalScheduledCount: 2,
      takenCount: 0,
      missedCount: 0,
      skippedCount: 0,
      byMedication: [],
    });
    vi.spyOn(statisticsService, 'getAdherenceInsights').mockResolvedValue({
      profileId: 12,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currentStreakDays: 0,
      longestStreakDays: 0,
      weakestTimeSlot: null,
      byTimeSlot: [],
    });

    const deferred = new Map<
      number,
      {
        resolve: (value: Awaited<ReturnType<typeof intakeService.updateIntakeStatus>>) => void;
        reject: (reason?: unknown) => void;
      }
    >();

    vi.spyOn(intakeService, 'updateIntakeStatus').mockImplementation(
      (_profileId, logId) =>
        new Promise((resolve, reject) => {
          deferred.set(logId, { resolve, reject });
        }),
    );

    const { invalidateSpy } = renderCalendarPage();

    expect(await screen.findByText('아침 혈압약')).toBeInTheDocument();
    const takenButtons = await screen.findAllByRole('button', { name: '먹었어요' });
    expect(takenButtons).toHaveLength(2);

    // 1번 약물 클릭 직후 2번 약물 버튼은 잠기지 않고 즉시 연속 클릭 가능해야 한다
    fireEvent.click(takenButtons[0]);
    expect(takenButtons[1]).toBeEnabled();
    fireEvent.click(takenButtons[1]);

    // 2건 모두 응답 전 0ms 낙관적 반영 (복용 취소 2건 + 월간 달력 전체 완료 2/2건)
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(2);
    });
    expect(
      screen.getByRole('button', { name: /2026년 11월 13일.*전체 완료, 2\/2건/ }),
    ).toBeInTheDocument();

    // 1번 약물만 서버 500 실패 → 1번만 개별 롤백, 2번은 TAKEN 유지, 아직 2번 진행 중이므로 invalidateQueries 미호출
    deferred.get(7801)!.reject(new Error('서버 오류 500'));

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '먹었어요' })).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(1);
    });
    expect(
      screen.getByRole('button', { name: /2026년 11월 13일.*일부 복용\/예정, 1\/2건/ }),
    ).toBeInTheDocument();
    expect(invalidateSpy).not.toHaveBeenCalled();

    // 2번 약물 최종 성공 → 모든 동시 뮤테이션이 0건에 도달해 1회만 invalidateQueries 호출
    deferred.get(7802)!.resolve({
      logId: 7802,
      previousStatus: 'PENDING',
      currentStatus: 'TAKEN',
      actualTakenAt: '2026-11-13T08:31:00+09:00',
      checkedByUserId: 1,
      checkedByUserName: '홍길동',
      medicationRemainingQuantity: 29,
      lowStockWarning: false,
    });

    await waitFor(() => {
      const intakeInvalidations = invalidateSpy.mock.calls.filter(
        ([arg]) =>
          Array.isArray(arg?.queryKey) &&
          arg.queryKey[0] === 'intake-logs' &&
          arg.queryKey[1] === 12,
      );
      expect(intakeInvalidations).toHaveLength(1);
    });
  });
});
