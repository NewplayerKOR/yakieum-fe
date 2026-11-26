import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScheduleSection } from '@/components/schedules/ScheduleSection';
import type { Medication } from '@/services/medication.service';
import * as scheduleService from '@/services/schedule.service';
import type { IntakeSchedule } from '@/services/schedule.service';
import { DosageUnit, MealTiming, ScheduleType, TimeSlot } from '@/types/enums';

function createMedication(overrides: Partial<Medication> = {}): Medication {
  return {
    medicationId: 10,
    profileId: 1,
    drugInfo: null,
    displayName: '코싹엘정',
    groupName: '비염약',
    dosageAmount: 1,
    dosageUnit: DosageUnit.TABLET,
    totalQuantity: 30,
    remainingQuantity: 28,
    lowStockWarning: false,
    instructionsMemo: null,
    active: true,
    warnings: [],
    ...overrides,
  };
}

function createSchedule(overrides: Partial<IntakeSchedule> = {}): IntakeSchedule {
  return {
    scheduleId: 1,
    profileId: 1,
    medicationId: 10,
    medicationDisplayName: '코싹엘정',
    medicationGroupName: '비염약',
    scheduleType: ScheduleType.TIME_SLOT,
    timeSlot: TimeSlot.MORNING,
    mealTiming: MealTiming.AFTER_MEAL,
    plannedTime: '08:30:00',
    intervalHours: null,
    daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
    startDate: '2026-11-20',
    endDate: null,
    alarmEnabled: true,
    active: true,
    ...overrides,
  };
}

function renderScheduleSection(medications: Medication[], onFeedback = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    onFeedback,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ScheduleSection
          profileId={1}
          medications={medications}
          canEdit
          onFeedback={onFeedback}
        />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ScheduleSection', () => {
  it('동일 약물 4개 시간대 등록 시 기본 약물별 보기에서 카드 1개로 압축 렌더링하고 펼침 시 개별 액션을 노출한다', async () => {
    const deleteSpy = vi.spyOn(scheduleService, 'deleteSchedule').mockResolvedValue(null);
    vi.spyOn(scheduleService, 'getSchedules').mockResolvedValue([
      createSchedule({ scheduleId: 1, timeSlot: TimeSlot.MORNING, plannedTime: '08:30:00' }),
      createSchedule({ scheduleId: 2, timeSlot: TimeSlot.LUNCH, plannedTime: '13:00:00' }),
      createSchedule({ scheduleId: 3, timeSlot: TimeSlot.DINNER, plannedTime: '19:00:00' }),
      createSchedule({ scheduleId: 4, timeSlot: TimeSlot.BEDTIME, plannedTime: '22:30:00' }),
    ]);

    const { container } = renderScheduleSection([createMedication()]);

    expect(await screen.findByText('코싹엘정')).toBeInTheDocument();
    const cards = container.querySelectorAll('details[data-medication-schedule-card]');
    expect(cards).toHaveLength(1);
    expect(screen.getByText('총 4회')).toBeInTheDocument();
    expect(screen.getByText(/아침 식후 30분 \(08:30\)/)).toBeInTheDocument();
    expect(screen.getByText(/취침 전 식후 30분 \(22:30\)/)).toBeInTheDocument();

    const summary = cards[0].querySelector('summary')!;
    fireEvent.click(summary);

    const scoped = within(cards[0] as HTMLElement);
    expect(scoped.getAllByRole('button', { name: '수정' })).toHaveLength(4);
    expect(scoped.getAllByRole('button', { name: '비활성화' })).toHaveLength(4);
    expect(scoped.getByRole('button', { name: '이 약물 시간 추가' })).toBeInTheDocument();

    fireEvent.click(scoped.getAllByRole('button', { name: '비활성화' })[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '비활성화' }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(1, 1);
    });
  });

  it('시간대별 보기 전환과 약물 그룹 필터가 정상 동작한다', async () => {
    vi.spyOn(scheduleService, 'getSchedules').mockResolvedValue([
      createSchedule({
        scheduleId: 1,
        medicationId: 10,
        medicationDisplayName: '코싹엘정',
        medicationGroupName: '비염약',
        timeSlot: TimeSlot.MORNING,
        plannedTime: '08:30:00',
      }),
      createSchedule({
        scheduleId: 2,
        medicationId: 20,
        medicationDisplayName: '아모디핀정',
        medicationGroupName: '고혈압약',
        scheduleType: ScheduleType.EXACT_TIME,
        timeSlot: null,
        mealTiming: MealTiming.ANYTIME,
        plannedTime: '21:00:00',
      }),
      createSchedule({
        scheduleId: 3,
        medicationId: 30,
        medicationDisplayName: '비타민D',
        medicationGroupName: null,
        timeSlot: TimeSlot.LUNCH,
        plannedTime: '12:30:00',
      }),
    ]);

    renderScheduleSection([
      createMedication({ medicationId: 10, displayName: '코싹엘정', groupName: '비염약' }),
      createMedication({ medicationId: 20, displayName: '아모디핀정', groupName: '고혈압약' }),
      createMedication({ medicationId: 30, displayName: '비타민D', groupName: null }),
    ]);

    const panel = await screen.findByRole('tabpanel');
    expect(within(panel).getByText('코싹엘정')).toBeInTheDocument();
    expect(within(panel).getByText('아모디핀정')).toBeInTheDocument();
    expect(within(panel).getByText('비타민D')).toBeInTheDocument();

    const filterGroup = screen.getByRole('group', { name: '복약 스케줄 약물 그룹 필터' });
    for (const chipName of ['전체 그룹', '고혈압약', '미분류']) {
      const chip = within(filterGroup).getByRole('button', { name: chipName });
      expect(chip).toHaveClass('touch-target-expand', '[@media(pointer:coarse)]:min-h-11');
    }
    fireEvent.click(within(filterGroup).getByRole('button', { name: '고혈압약' }));
    expect(within(panel).getByText('아모디핀정')).toBeInTheDocument();
    expect(within(panel).queryByText('코싹엘정')).not.toBeInTheDocument();
    expect(within(panel).queryByText('비타민D')).not.toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole('button', { name: '전체 그룹' }));
    fireEvent.click(screen.getByRole('tab', { name: /시간대별 보기/ }));

    const timePanel = screen.getByRole('tabpanel');
    expect(within(timePanel).getByRole('heading', { name: '아침' })).toBeInTheDocument();
    expect(within(timePanel).getByRole('heading', { name: '점심' })).toBeInTheDocument();
    expect(within(timePanel).getByRole('heading', { name: '직접 설정 · 간격' })).toBeInTheDocument();
  });
});
