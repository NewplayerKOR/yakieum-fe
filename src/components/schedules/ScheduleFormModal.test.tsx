import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as intakeService from '@/services/intake.service';
import type { Medication } from '@/services/medication.service';
import * as scheduleService from '@/services/schedule.service';
import { ScheduleFormModal } from './ScheduleFormModal';
import { ScheduleSection } from './ScheduleSection';

const sampleMedication: Medication = {
  medicationId: 201,
  profileId: 12,
  drugInfo: {
    drugCacheId: 101,
    itemSeq: '202106092',
    itemName: '타이레놀정500밀리그람',
    etcOtcName: '일반의약품',
    itemImageUrl: null,
  },
  displayName: '해열진통제 (타이레놀 500mg)',
  groupName: null,
  dosageAmount: 1,
  dosageUnit: 'TABLET',
  totalQuantity: 30,
  remainingQuantity: 24,
  lowStockWarning: false,
  instructionsMemo: '열이 날 때 식후 복용',
  active: true,
  warnings: [],
};

function renderModal(
  props?: Partial<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSaved: (schedule: scheduleService.IntakeSchedule, isNew: boolean) => void;
    editingSchedule: scheduleService.IntakeSchedule | null;
  }>,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const onOpenChange = props?.onOpenChange ?? vi.fn();
  const onSaved = props?.onSaved ?? vi.fn();

  const view = render(
    <QueryClientProvider client={queryClient}>
      <ScheduleFormModal
        open={props?.open ?? true}
        onOpenChange={onOpenChange}
        profileId={12}
        medications={[sampleMedication]}
        editingSchedule={props?.editingSchedule}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );

  return { ...view, queryClient, invalidateSpy, onOpenChange, onSaved };
}

describe('ScheduleFormModal 하이브리드 복약 스케줄 폼', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      });
    }
  });

  it('스케줄 유형(TIME_SLOT / EXACT_TIME / INTERVAL_HOURS)에 따라 조건부 입력 필드를 전환한다', () => {
    renderModal();

    expect(screen.getByLabelText('생활 슬롯')).toBeInTheDocument();
    expect(screen.getByLabelText('식전/식후 오프셋')).toBeInTheDocument();
    expect(screen.getByLabelText('사용자 지정 시각 (선택)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'EXACT_TIME' },
    });
    expect(screen.queryByLabelText('생활 슬롯')).not.toBeInTheDocument();
    expect(screen.getByLabelText('복용 시각 (HH:mm)')).toBeInTheDocument();
    expect(screen.getByLabelText('복용 시점 (선택)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'INTERVAL_HOURS' },
    });
    expect(screen.queryByLabelText('복용 시각 (HH:mm)')).not.toBeInTheDocument();
    expect(screen.getByLabelText('초회 복용 시각 (HH:mm)')).toBeInTheDocument();
    expect(screen.getByLabelText('복용 간격 (시간)')).toBeInTheDocument();
  });

  it('SCHEDULE_INVALID_CONFIG 방어를 위해 유형별 필수값·요일·종료일 유효성을 검증한다', async () => {
    const createSpy = vi.spyOn(scheduleService, 'createSchedule');
    renderModal();

    // 1) EXACT_TIME 선택 후 복용 시각 미입력
    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'EXACT_TIME' },
    });
    fireEvent.click(screen.getByRole('button', { name: '스케줄 등록' }));
    expect(await screen.findByText('정확한 복용 시각(HH:mm)을 입력해 주세요.')).toBeInTheDocument();

    // 2) INTERVAL_HOURS 선택 후 초회 시각/간격 미입력 + 요일 전부 해제 + 종료일 < 시작일
    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'INTERVAL_HOURS' },
    });
    for (const dayLabel of ['월', '화', '수', '목', '금', '토', '일']) {
      fireEvent.click(screen.getByRole('button', { name: dayLabel }));
    }
    fireEvent.click(screen.getByLabelText('시작일'));
    fireEvent.click(screen.getByRole('button', { name: '+1주' }));
    fireEvent.click(screen.getByLabelText('종료일 (선택)'));
    fireEvent.click(screen.getByRole('button', { name: '오늘' }));

    fireEvent.click(screen.getByRole('button', { name: '스케줄 등록' }));

    expect(await screen.findByText('초회 복용 시각(HH:mm)을 입력해 주세요.')).toBeInTheDocument();
    expect(screen.getByText('복용 간격(1~24시간)을 입력해 주세요.')).toBeInTheDocument();
    expect(screen.getByText('최소 1개 이상의 요일을 선택해 주세요.')).toBeInTheDocument();
    expect(screen.getByText('종료일은 시작일 이후여야 합니다.')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('스케줄 등록 후 schedules 및 intake-logs 캐시를 무효화하고 콜백을 호출한다', async () => {
    const savedSchedule: scheduleService.IntakeSchedule = {
      scheduleId: 301,
      profileId: 12,
      medicationId: 201,
      medicationDisplayName: '해열진통제 (타이레놀 500mg)',
      scheduleType: 'INTERVAL_HOURS',
      timeSlot: null,
      mealTiming: null,
      plannedTime: '08:00:00',
      intervalHours: 8,
      daysOfWeek: ['MON', 'WED', 'FRI'],
      startDate: '2026-11-13',
      endDate: null,
      alarmEnabled: true,
      active: true,
    };
    const createSpy = vi
      .spyOn(scheduleService, 'createSchedule')
      .mockResolvedValueOnce(savedSchedule);
    const onSaved = vi.fn();
    const onOpenChange = vi.fn();

    const { invalidateSpy } = renderModal({ onSaved, onOpenChange });

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'INTERVAL_HOURS' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 시각 (HH:mm)'), {
      target: { value: 'AM' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 시'), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 분'), {
      target: { value: '00' },
    });
    fireEvent.change(screen.getByLabelText('복용 간격 (시간)'), {
      target: { value: '8' },
    });

    for (const dayLabel of ['화', '목', '토', '일']) {
      fireEvent.click(screen.getByRole('button', { name: dayLabel }));
    }

    fireEvent.click(screen.getByRole('button', { name: '스케줄 등록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          medicationId: 201,
          scheduleType: 'INTERVAL_HOURS',
          timeSlot: null,
          mealTiming: 'ANYTIME',
          customPlannedTime: '08:00',
          intervalHours: 8,
          daysOfWeek: ['MON', 'WED', 'FRI'],
          alarmEnabled: true,
        }),
      );
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['schedules', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(onSaved).toHaveBeenCalledWith(savedSchedule, true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('시작일 기본값으로 UTC가 아닌 로컬 날짜(getLocalDateString)를 사용한다', () => {
    const localMidnightDate = new Date(2026, 10, 13, 0, 30, 0);
    expect(intakeService.getLocalDateString(localMidnightDate)).toBe('2026-11-13');

    const localSpy = vi.spyOn(intakeService, 'getLocalDateString').mockReturnValue('2026-11-13');
    const utcSpy = vi.spyOn(Date.prototype, 'toISOString').mockReturnValue('2026-11-12T15:30:00.000Z');

    renderModal();

    expect(localSpy).toHaveBeenCalled();
    expect(utcSpy).not.toHaveBeenCalled();
    expect(screen.getByLabelText('시작일')).toHaveAttribute('data-value', '2026-11-13');
    expect(screen.getByLabelText('시작일')).toHaveTextContent('2026-11-13');
  });

  it('TIME_SLOT 스케줄을 INTERVAL_HOURS로 수정할 때 mealTiming을 ANYTIME으로 정규화하고 ScheduleSection에 식후 라벨을 노출하지 않는다', async () => {
    const existingTimeSlot: scheduleService.IntakeSchedule = {
      scheduleId: 302,
      profileId: 12,
      medicationId: 201,
      medicationDisplayName: '해열진통제 (타이레놀 500mg)',
      scheduleType: 'TIME_SLOT',
      timeSlot: 'MORNING',
      mealTiming: 'AFTER_MEAL',
      plannedTime: '08:30:00',
      intervalHours: null,
      daysOfWeek: ['MON', 'TUE'],
      startDate: '2026-11-13',
      endDate: null,
      alarmEnabled: true,
      active: true,
    };

    const updatedInterval: scheduleService.IntakeSchedule = {
      ...existingTimeSlot,
      scheduleType: 'INTERVAL_HOURS',
      timeSlot: null,
      mealTiming: 'ANYTIME',
      plannedTime: '09:00:00',
      intervalHours: 8,
    };

    const updateSpy = vi
      .spyOn(scheduleService, 'updateSchedule')
      .mockResolvedValueOnce(updatedInterval);

    const { unmount } = renderModal({ editingSchedule: existingTimeSlot });

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'INTERVAL_HOURS' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 시각 (HH:mm)'), {
      target: { value: 'AM' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 시'), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByLabelText('초회 복용 분'), {
      target: { value: '00' },
    });
    fireEvent.change(screen.getByLabelText('복용 간격 (시간)'), {
      target: { value: '8' },
    });
    fireEvent.click(screen.getByRole('button', { name: '스케줄 수정' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        12,
        302,
        expect.objectContaining({
          scheduleType: 'INTERVAL_HOURS',
          timeSlot: null,
          mealTiming: 'ANYTIME',
          intervalHours: 8,
        }),
      );
    });
    unmount();

    vi.spyOn(scheduleService, 'getSchedules').mockResolvedValueOnce([updatedInterval]);
    const sectionClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={sectionClient}>
        <ScheduleSection
          profileId={12}
          medications={[sampleMedication]}
          canEdit
          onFeedback={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const scheduleSummary = await screen.findByText(/8시간 간격/);
    expect(scheduleSummary).not.toHaveTextContent('식후 (+30분)');
    expect(scheduleSummary).not.toHaveTextContent('식사 무관');
  });
});
