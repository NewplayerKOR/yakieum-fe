import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as intakeService from '@/services/intake.service';
import type { IntakeChecklistResponse } from '@/services/intake.service';
import { TodayIntakeSection } from './TodayIntakeSection';

function createChecklist(
  logs: IntakeChecklistResponse['logs'],
): IntakeChecklistResponse {
  return {
    profileId: 12,
    profileName: '어머니',
    date: '2026-11-13',
    summary: {
      totalCount: logs.length,
      takenCount: logs.filter((l) => l.status === 'TAKEN').length,
      pendingCount: logs.filter((l) => l.status === 'PENDING').length,
      snoozedCount: logs.filter((l) => l.status === 'SNOOZED').length,
      skippedCount: logs.filter((l) => l.status === 'SKIPPED').length,
      missedCount: logs.filter((l) => l.status === 'MISSED').length,
    },
    logs,
  };
}

function renderSection(canEdit = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TodayIntakeSection profileId={12} canEdit={canEdit} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...view, queryClient, invalidateSpy };
}

describe('TodayIntakeSection 오늘의 복약 대시보드', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('시간순 복약 카드와 공동 간병 checkedByUserName을 표시하고 원터치 먹었어요(TAKEN)를 처리한다', async () => {
    const checklist = createChecklist([
      {
        logId: 1002,
        scheduleId: 302,
        medicationId: 202,
        medicationDisplayName: '비타민D 1000IU',
        dosageAmount: 1,
        dosageUnit: 'CAPSULE',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-13T12:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 1001,
        scheduleId: 301,
        medicationId: 201,
        medicationDisplayName: '아침 혈압약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-13T08:00:00+09:00',
        status: 'TAKEN',
        actualTakenAt: '2026-11-13T08:05:00+09:00',
        checkedByUserName: '홍길동',
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockResolvedValueOnce({
        logId: 1002,
        previousStatus: 'PENDING',
        currentStatus: 'TAKEN',
        actualTakenAt: '2026-11-13T12:31:00+09:00',
        checkedByUserId: 1,
        checkedByUserName: '홍길동',
        medicationRemainingQuantity: 2,
        lowStockWarning: true,
      });

    const { invalidateSpy } = renderSection(true);

    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((el) => el.textContent)).toEqual([
      '아침 혈압약',
      '비타민D 1000IU',
    ]);
    expect(screen.getByText(/체크: 홍길동/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '먹었어요' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 1002, { status: 'TAKEN' });
    });

    expect(
      await screen.findByText(/복용을 기록했습니다\. \(잔여 수량: 2\) · 잔여 수량이 부족합니다\./),
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
  });

  it('다시 알림(10분 후)과 snoozeCount >= 3 제한 및 PENDING 롤백을 처리한다', async () => {
    const checklist = createChecklist([
      {
        logId: 1003,
        scheduleId: 303,
        medicationId: 203,
        medicationDisplayName: '점심 위장약',
        dosageAmount: 1,
        dosageUnit: 'PACKET',
        timeSlot: 'LUNCH',
        mealTiming: 'BEFORE_MEAL',
        scheduledDateTime: '2026-11-13T12:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 1,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 1004,
        scheduleId: 304,
        medicationId: 204,
        medicationDisplayName: '저녁 영양제',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'DINNER',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-13T18:30:00+09:00',
        status: 'SNOOZED',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 3,
        nextSnoozeAt: '2026-11-13T19:00:00+09:00',
        note: null,
      },
      {
        logId: 1005,
        scheduleId: 305,
        medicationId: 205,
        medicationDisplayName: '완료된 약물',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-13T08:00:00+09:00',
        status: 'TAKEN',
        actualTakenAt: '2026-11-13T08:10:00+09:00',
        checkedByUserName: '김보호',
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const snoozeSpy = vi.spyOn(intakeService, 'snoozeIntake').mockResolvedValueOnce({
      logId: 1003,
      status: 'SNOOZED',
      snoozeCount: 2,
      maxSnoozeCount: 3,
      nextSnoozeAt: '2026-11-13T12:10:00+09:00',
    });
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockResolvedValueOnce({
        logId: 1005,
        previousStatus: 'TAKEN',
        currentStatus: 'PENDING',
        actualTakenAt: null,
        checkedByUserId: 2,
        checkedByUserName: '김보호',
        medicationRemainingQuantity: 15,
        lowStockWarning: false,
      });

    renderSection(true);

    await screen.findByText('점심 위장약');

    const snooze10Buttons = screen.getAllByRole('button', { name: '10분 후' });
    expect(snooze10Buttons[0]).toBeEnabled();
    expect(snooze10Buttons[1]).toBeDisabled();
    expect(screen.getByText('다시 알림 3회 한도에 도달했습니다.')).toBeInTheDocument();

    fireEvent.click(snooze10Buttons[0]);
    await waitFor(() => {
      expect(snoozeSpy).toHaveBeenCalledWith(12, 1003, { snoozeMinutes: 10 });
    });

    fireEvent.click(screen.getByRole('button', { name: '복용 취소' }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 1005, { status: 'PENDING' });
    });
    expect(
      await screen.findByText(/복용 대기 상태로 되돌렸습니다\. \(잔여 수량: 15\)/),
    ).toBeInTheDocument();
  });

  it('VIEWER 권한에서는 체크·다시 알림·복용 취소 버튼을 숨긴다', async () => {
    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValueOnce(
      createChecklist([
        {
          logId: 1006,
          scheduleId: 306,
          medicationId: 206,
          medicationDisplayName: '확인 전용 약물',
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
      ]),
    );

    renderSection(false);

    await screen.findByText('확인 전용 약물');
    expect(screen.getByText(/읽기 전용\(VIEWER\) 권한/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '먹었어요' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '10분 후' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '건너뛰기' })).not.toBeInTheDocument();
  });
});
