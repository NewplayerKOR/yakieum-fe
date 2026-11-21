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
    onSaved: (
      schedule: scheduleService.IntakeSchedule | scheduleService.IntakeSchedule[],
      isNew: boolean,
    ) => void;
    editingSchedule: scheduleService.IntakeSchedule | null;
    medications: Medication[];
    defaultMedicationId: number | null;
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
        medications={props?.medications ?? [sampleMedication]}
        defaultMedicationId={props?.defaultMedicationId}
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
    expect(screen.getByText('선택 사항')).toBeInTheDocument();
    expect(
      screen.getByText(
        '비워 두면 프로필에 설정한 기본 시각과 식전/식후 오프셋이 자동 적용됩니다. 특정 시각으로 지정할 때만 선택하세요.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('복약 알림 활성화')).toBeInTheDocument();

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
      medicationGroupName: null,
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
      medicationGroupName: null,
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

  it('TIME_SLOT 복수 슬롯 선택 시 [groupName] 표기와 함께 createSchedulesBatch를 원자적으로 호출한다', async () => {
    const groupedMed: Medication = {
      ...sampleMedication,
      medicationId: 202,
      displayName: '코감기약',
      groupName: '비염약',
    };
    const batchSchedules: scheduleService.IntakeSchedule[] = [
      {
        scheduleId: 411,
        profileId: 12,
        medicationId: 202,
        medicationDisplayName: '코감기약',
        medicationGroupName: '비염약',
        scheduleType: 'TIME_SLOT',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        plannedTime: '08:30:00',
        intervalHours: null,
        daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        startDate: '2026-11-14',
        endDate: null,
        alarmEnabled: true,
        active: true,
      },
      {
        scheduleId: 412,
        profileId: 12,
        medicationId: 202,
        medicationDisplayName: '코감기약',
        medicationGroupName: '비염약',
        scheduleType: 'TIME_SLOT',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        plannedTime: '13:00:00',
        intervalHours: null,
        daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        startDate: '2026-11-14',
        endDate: null,
        alarmEnabled: true,
        active: true,
      },
      {
        scheduleId: 413,
        profileId: 12,
        medicationId: 202,
        medicationDisplayName: '코감기약',
        medicationGroupName: '비염약',
        scheduleType: 'TIME_SLOT',
        timeSlot: 'DINNER',
        mealTiming: 'AFTER_MEAL',
        plannedTime: '19:15:00',
        intervalHours: null,
        daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        startDate: '2026-11-14',
        endDate: null,
        alarmEnabled: true,
        active: true,
      },
    ];

    const batchSpy = vi.spyOn(scheduleService, 'createSchedulesBatch').mockResolvedValueOnce({
      createdCount: 3,
      schedules: batchSchedules,
    });
    const singleSpy = vi.spyOn(scheduleService, 'createSchedule');
    const onSaved = vi.fn();

    const { invalidateSpy } = renderModal({
      medications: [groupedMed],
      onSaved,
    });

    expect(screen.getByRole('option', { name: '[비염약] 코감기약' })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('점심'));
    fireEvent.click(screen.getByLabelText('저녁'));

    // 저녁 슬롯만 사용자 지정 시각 19:15 입력
    fireEvent.change(screen.getByLabelText('저녁 사용자 지정 시각 (선택)'), {
      target: { value: 'PM' },
    });
    fireEvent.change(screen.getByLabelText('저녁 시'), {
      target: { value: '7' },
    });
    fireEvent.change(screen.getByLabelText('저녁 분'), {
      target: { value: '15' },
    });

    fireEvent.click(screen.getByRole('button', { name: '스케줄 3건 일괄 등록' }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(12, {
        schedules: [
          expect.objectContaining({
            medicationId: 202,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'MORNING',
            customPlannedTime: null,
          }),
          expect.objectContaining({
            medicationId: 202,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'LUNCH',
            customPlannedTime: null,
          }),
          expect.objectContaining({
            medicationId: 202,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'DINNER',
            customPlannedTime: '19:15',
          }),
        ],
      });
    });

    expect(singleSpy).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['schedules', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(onSaved).toHaveBeenCalledWith(batchSchedules, true);
  });

  it('EXACT_TIME 다건 시각 추가·중복 검증 후 일괄 등록하고 최대 30건 상한을 제한한다', async () => {
    const batchSpy = vi.spyOn(scheduleService, 'createSchedulesBatch').mockResolvedValueOnce({
      createdCount: 2,
      schedules: [
        {
          scheduleId: 421,
          profileId: 12,
          medicationId: 201,
          medicationDisplayName: '해열진통제 (타이레놀 500mg)',
          medicationGroupName: null,
          scheduleType: 'EXACT_TIME',
          timeSlot: null,
          mealTiming: 'AFTER_MEAL',
          plannedTime: '08:00:00',
          intervalHours: null,
          daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          startDate: '2026-11-14',
          endDate: null,
          alarmEnabled: true,
          active: true,
        },
        {
          scheduleId: 422,
          profileId: 12,
          medicationId: 201,
          medicationDisplayName: '해열진통제 (타이레놀 500mg)',
          medicationGroupName: null,
          scheduleType: 'EXACT_TIME',
          timeSlot: null,
          mealTiming: 'AFTER_MEAL',
          plannedTime: '20:00:00',
          intervalHours: null,
          daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
          startDate: '2026-11-14',
          endDate: null,
          alarmEnabled: true,
          active: true,
        },
      ],
    });

    renderModal();

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'EXACT_TIME' },
    });
    expect(screen.getByText(/최대 30건까지 일괄 등록할 수 있습니다/)).toBeInTheDocument();

    // 첫 번째 08:00
    fireEvent.change(screen.getByLabelText('복용 시각 (HH:mm)'), { target: { value: 'AM' } });
    fireEvent.change(screen.getByLabelText('복용 시'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('복용 분'), { target: { value: '00' } });

    // 두 번째 추가 (먼저 중복 검증 테스트 후 20:00으로 수정)
    fireEvent.click(screen.getByRole('button', { name: '복용 시각 추가' }));
    fireEvent.change(screen.getByLabelText('복용 시각 2 (HH:mm)'), { target: { value: 'AM' } });
    fireEvent.change(screen.getByLabelText('복용 2 시'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('복용 2 분'), { target: { value: '00' } });

    fireEvent.click(screen.getByRole('button', { name: '스케줄 2건 일괄 등록' }));
    expect(
      await screen.findByText('중복된 복용 시각은 함께 등록할 수 없습니다.'),
    ).toBeInTheDocument();
    expect(batchSpy).not.toHaveBeenCalled();

    // 두 번째를 20:00으로 변경
    fireEvent.change(screen.getByLabelText('복용 시각 2 (HH:mm)'), { target: { value: 'PM' } });
    fireEvent.change(screen.getByLabelText('복용 2 시'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('복용 2 분'), { target: { value: '00' } });

    fireEvent.click(screen.getByRole('button', { name: '스케줄 2건 일괄 등록' }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(12, {
        schedules: [
          expect.objectContaining({ scheduleType: 'EXACT_TIME', customPlannedTime: '08:00' }),
          expect.objectContaining({ scheduleType: 'EXACT_TIME', customPlannedTime: '20:00' }),
        ],
      });
    });
  });

  it('일괄 등록 API 실패 시 @Transactional 전체 롤백 안내 오류를 표시하고 모달을 닫지 않는다', async () => {
    vi.spyOn(scheduleService, 'createSchedulesBatch').mockRejectedValueOnce(
      new Error('2번째 스케줄 시간이 유효하지 않습니다.'),
    );
    const onOpenChange = vi.fn();

    renderModal({ onOpenChange });

    fireEvent.click(screen.getByLabelText('점심'));
    fireEvent.click(screen.getByRole('button', { name: '스케줄 2건 일괄 등록' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /원자적 일괄 등록 오류로 전체 항목이 저장되지 않고 롤백되었습니다\./,
    );
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('ScheduleSection에서 medicationGroupName 배지를 표시한다', async () => {
    vi.spyOn(scheduleService, 'getSchedules').mockResolvedValueOnce([
      {
        scheduleId: 451,
        profileId: 12,
        medicationId: 202,
        medicationDisplayName: '코감기약',
        medicationGroupName: '비염약',
        scheduleType: 'TIME_SLOT',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        plannedTime: '08:30:00',
        intervalHours: null,
        daysOfWeek: ['MON', 'WED', 'FRI'],
        startDate: '2026-11-14',
        endDate: null,
        alarmEnabled: true,
        active: true,
      },
    ]);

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

    expect(await screen.findByText('코감기약')).toBeInTheDocument();
    expect(screen.getByText('비염약')).toBeInTheDocument();
  });

  it('모달이 열린 상태에서 medications 목록이 백그라운드 재조회되어도 작성 중인 스케줄 입력값을 초기화하지 않는다', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const initialMeds: Medication[] = [sampleMedication];
    const refetchedMeds: Medication[] = [
      { ...sampleMedication, remainingQuantity: 23 },
      { ...sampleMedication, medicationId: 202, displayName: '추가 약물' },
    ];

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <ScheduleFormModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          medications={initialMeds}
          onSaved={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.change(screen.getByLabelText('스케줄 유형'), { target: { value: 'EXACT_TIME' } });
    fireEvent.click(screen.getByRole('button', { name: '복용 시각 추가' }));
    const mondayBtn = screen.getByRole('button', { name: '월' });
    fireEvent.click(mondayBtn);
    await waitFor(() => {
      expect(mondayBtn).toHaveAttribute('aria-pressed', 'false');
    });
    expect(screen.getByLabelText('복용 시각 2 (HH:mm)')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <ScheduleFormModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          medications={refetchedMeds}
          onSaved={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect((screen.getByLabelText('스케줄 유형') as HTMLSelectElement).value).toBe('EXACT_TIME');
      expect(screen.getByRole('button', { name: '월' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByLabelText('복용 시각 2 (HH:mm)')).toBeInTheDocument();
    });
  });

  it('복용 요일 group 역할, INTERVAL_HOURS inputMode 및 검증 실패 시 aria-describedby·포커스 이동을 적용한다', async () => {
    renderModal();

    const daysGroup = screen.getByRole('group', { name: '복용 요일' });
    expect(daysGroup).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('스케줄 유형'), {
      target: { value: 'INTERVAL_HOURS' },
    });

    const intervalInput = await screen.findByLabelText('복용 간격 (시간)');
    expect(intervalInput).toHaveAttribute('inputmode', 'numeric');
    fireEvent.change(intervalInput, { target: { value: '8' } });

    fireEvent.click(screen.getByRole('button', { name: '스케줄 등록' }));

    await waitFor(() => {
      const startTimeSelect = document.getElementById('schedule-interval-start');
      expect(startTimeSelect).toHaveAttribute('aria-invalid', 'true');
      expect(startTimeSelect).toHaveAttribute('aria-describedby', 'schedule-interval-start-error');
      expect(document.getElementById('schedule-interval-start-error')).toHaveTextContent(
        '초회 복용 시각(HH:mm)을 입력해 주세요.',
      );
      expect(document.activeElement).toBe(startTimeSelect);
    });
  });

  it('외용제(연고·크림) 선택 시 식전/식후 오프셋 기본값을 ANYTIME(식사 무관)으로 자동 설정한다', async () => {
    const externalMed: Medication = {
      ...sampleMedication,
      medicationId: 299,
      displayName: '비판텐 연고',
      groupName: '외용제(연고·크림)',
      dosageUnit: 'APPLY',
      administrationRoute: 'TOPICAL',
    };

    renderModal({ medications: [sampleMedication, externalMed] });

    const mealSelect = screen.getByLabelText('식전/식후 오프셋') as HTMLSelectElement;
    expect(mealSelect.value).toBe('AFTER_MEAL');

    fireEvent.change(screen.getByLabelText('복용 약물'), {
      target: { value: '299' },
    });

    await waitFor(() => {
      expect(mealSelect.value).toBe('ANYTIME');
    });
  });
});
