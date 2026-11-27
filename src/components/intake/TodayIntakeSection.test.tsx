import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFLINE_QUEUED_BADGE_TEXT,
  clearOfflineIntakeQueue,
  readOfflineIntakeQueue,
} from '@/lib/offline-intake-queue';
import * as intakeService from '@/services/intake.service';
import type { IntakeChecklistResponse } from '@/services/intake.service';
import * as medicationService from '@/services/medication.service';
import { ApiError, ErrorCode, TransientErrorCode } from '@/types/error-codes';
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

function renderSection(
  canEdit = true,
  options?: {
    highlightLogId?: number | null;
    highlightLogIds?: number[];
    highlightGroupName?: string | null;
    notificationType?: string | null;
    checkedByUserName?: string | null;
  },
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TodayIntakeSection
          profileId={12}
          canEdit={canEdit}
          highlightLogId={options?.highlightLogId}
          highlightLogIds={options?.highlightLogIds}
          highlightGroupName={options?.highlightGroupName}
          notificationType={options?.notificationType}
          checkedByUserName={options?.checkedByUserName}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...view, queryClient, invalidateSpy };
}

describe('TodayIntakeSection 오늘의 복약 대시보드', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearOfflineIntakeQueue();
    localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([]);
  });

  afterEach(() => {
    clearOfflineIntakeQueue();
    localStorage.clear();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('시간순 복약 카드와 공동 간병 checkedByUserName을 표시하고 원터치 먹었어요(TAKEN)를 처리한다', async () => {
    const checklist = createChecklist([
      {
        logId: 1002,
        scheduleId: 302,
        medicationId: 202,
        medicationDisplayName: '비타민D 1000IU',
        medicationGroupName: null,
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
        medicationGroupName: null,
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
        medicationGroupName: null,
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
        medicationGroupName: null,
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
        medicationGroupName: null,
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
      ]),
    );

    renderSection(false);

    await screen.findByText('확인 전용 약물');
    expect(screen.getByText(/읽기 전용\(VIEWER\) 권한/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '먹었어요' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '10분 후' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '건너뛰기' })).not.toBeInTheDocument();
  });

  it('생활 슬롯·직접 설정 시각으로 섹션을 구분하고 medicationGroupName·instructionsMemo·품목구분·낱알 이미지를 표시한다', async () => {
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
        instructionsMemo: '콧물 심할 때 아침 복용',
        active: true,
        warnings: [],
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValueOnce(
      createChecklist([
        {
          logId: 1101,
          scheduleId: 401,
          medicationId: 211,
          medicationDisplayName: '코싹정',
          medicationGroupName: '비염약',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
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
        {
          logId: 1102,
          scheduleId: 402,
          medicationId: 212,
          medicationDisplayName: '시간지정 유산균',
          medicationGroupName: null,
          dosageAmount: 1,
          dosageUnit: 'CAPSULE',
          timeSlot: null,
          mealTiming: 'ANYTIME',
          scheduledDateTime: '2026-11-13T15:00:00+09:00',
          status: 'PENDING',
          actualTakenAt: null,
          checkedByUserName: null,
          snoozeCount: 0,
          nextSnoozeAt: null,
          note: null,
        },
      ]),
    );

    renderSection(true);

    expect(await screen.findByText('코싹정')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '아침' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '직접 설정 시각' })).toBeInTheDocument();
    expect(screen.getByText('비염약')).toBeInTheDocument();
    expect(screen.getByText('전문의약품')).toBeInTheDocument();
    expect(screen.getByText('복용 목적: 콧물 심할 때 아침 복용')).toBeInTheDocument();

    const pillImage = screen.getByRole('img', { name: '코싹정' });
    expect(pillImage).toHaveAttribute('src', 'https://nedrug.mfds.go.kr/img/pill-cossak.jpg');
  });

  it('오프라인 상태에서 복약 체크 시 임시 큐잉·낙관적 요약/배지 표시 후 [지금 동기화]로 반영한다', async () => {
    const checklist = createChecklist([
      {
        logId: 1301,
        scheduleId: 501,
        medicationId: 231,
        medicationDisplayName: '저녁 혈압약',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'DINNER',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-13T19:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockResolvedValue({
        logId: 1301,
        previousStatus: 'PENDING',
        currentStatus: 'TAKEN',
        actualTakenAt: '2026-11-13T19:02:00+09:00',
        checkedByUserId: 1,
        checkedByUserName: '홍길동',
        medicationRemainingQuantity: 10,
        lowStockWarning: false,
      });

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const { invalidateSpy } = renderSection(true);
    expect(await screen.findByText('저녁 혈압약')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '먹었어요' }));

    expect(
      await screen.findByText(/오프라인 상태에서 복용 완료로 임시 저장했습니다/),
    ).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();
    expect(screen.getByText(OFFLINE_QUEUED_BADGE_TEXT)).toBeInTheDocument();
    expect(
      screen.getByText('오프라인 임시 저장 1건 · 연결 복구 시 자동 반영됩니다.'),
    ).toBeInTheDocument();
    expect(readOfflineIntakeQueue()).toHaveLength(1);
    expect(screen.getByRole('button', { name: '복용 취소' })).toBeInTheDocument();

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    fireEvent.click(screen.getByRole('button', { name: '지금 동기화' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(12, 1301, {
        status: 'TAKEN',
        actualTakenAt: expect.any(String),
      });
    });
    await waitFor(() => {
      expect(readOfflineIntakeQueue()).toHaveLength(0);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
    expect(
      await screen.findByText('오프라인 복약 기록 1건을 서버에 반영했습니다.'),
    ).toBeInTheDocument();
  });

  it('일시 네트워크 오류 시 큐에 저장하고 online 복구 시 400 INTAKE_INVALID_STATUS_TRANSITION도 성공처럼 Dequeue한다', async () => {
    const checklist = createChecklist([
      {
        logId: 1302,
        scheduleId: 502,
        medicationId: 232,
        medicationDisplayName: '취침 영양제',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'CAPSULE',
        timeSlot: 'BEDTIME',
        mealTiming: 'ANYTIME',
        scheduledDateTime: '2026-11-13T22:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const updateSpy = vi
      .spyOn(intakeService, 'updateIntakeStatus')
      .mockRejectedValueOnce(
        new ApiError({
          status: 0,
          code: TransientErrorCode.NETWORK_ERROR,
          message: 'Network Error',
        }),
      )
      .mockRejectedValueOnce(
        new ApiError({
          status: 400,
          code: ErrorCode.INTAKE_INVALID_STATUS_TRANSITION,
          message: '이미 처리된 상태 전환입니다.',
        }),
      );

    const { invalidateSpy } = renderSection(true);
    expect(await screen.findByText('취침 영양제')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '먹었어요' }));

    expect(await screen.findByText(OFFLINE_QUEUED_BADGE_TEXT)).toBeInTheDocument();
    expect(readOfflineIntakeQueue()).toHaveLength(1);

    window.dispatchEvent(new Event('online'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(readOfflineIntakeQueue()).toHaveLength(0);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
  });

  it('시간대 섹션에 대기 항목이 2건 이상이면 일괄 복용 완료 버튼을 표시하고 batch-status 응답·캐시 무효화를 처리한다', async () => {
    const checklist = createChecklist([
      {
        logId: 8001,
        scheduleId: 401,
        medicationId: 201,
        medicationDisplayName: '아침 혈압약',
        medicationGroupName: '고혈압약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 8002,
        scheduleId: 402,
        medicationId: 202,
        medicationDisplayName: '아침 비타민',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'CAPSULE',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T08:30:00+09:00',
        status: 'MISSED',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 8003,
        scheduleId: 403,
        medicationId: 203,
        medicationDisplayName: '점심 위장약',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T12:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const batchSpy = vi.spyOn(intakeService, 'batchUpdateIntakeStatus').mockResolvedValueOnce({
      targetStatus: 'TAKEN',
      updatedCount: 1,
      skippedCount: 1,
      items: [
        {
          logId: 8001,
          previousStatus: 'PENDING',
          currentStatus: 'TAKEN',
          alreadyUpdated: false,
          medicationRemainingQuantity: 2,
          lowStockWarning: true,
        },
        {
          logId: 8002,
          previousStatus: 'TAKEN',
          currentStatus: 'TAKEN',
          alreadyUpdated: true,
          medicationRemainingQuantity: 10,
          lowStockWarning: false,
        },
      ],
    });

    const { invalidateSpy } = renderSection(true);

    const batchButton = await screen.findByRole('button', { name: '2건 모두 먹었어요' });
    // 점심 섹션은 대기 1건이므로 일괄 버튼이 1개만 존재
    expect(screen.getAllByRole('button', { name: /모두 먹었어요/ })).toHaveLength(1);

    fireEvent.click(batchButton);

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(12, {
        logIds: [8001, 8002],
        status: 'TAKEN',
      });
    });

    expect(
      await screen.findByText(
        /1건 복용을 기록했습니다\. \(1건은 이미 반영됨\) · 잔여 수량이 부족한 약물이 있습니다\./,
      ),
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['intake-logs', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['medications', 12] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['statistics', 12] });
  });

  it('오프라인 상태에서 일괄 복용 완료를 누르면 동일 actualTakenAt으로 큐에 일괄 적재하고 낙관적 UI를 즉시 반영한다', async () => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const checklist = createChecklist([
      {
        logId: 8101,
        scheduleId: 411,
        medicationId: 211,
        medicationDisplayName: '저녁 약 A',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'DINNER',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T18:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 8102,
        scheduleId: 412,
        medicationId: 212,
        medicationDisplayName: '저녁 약 B',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'DINNER',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T18:30:00+09:00',
        status: 'SNOOZED',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 1,
        nextSnoozeAt: '2026-11-19T18:40:00+09:00',
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    const batchSpy = vi.spyOn(intakeService, 'batchUpdateIntakeStatus');

    renderSection(true);
    const batchButton = await screen.findByRole('button', { name: '2건 모두 먹었어요' });
    fireEvent.click(batchButton);

    expect(
      await screen.findByText(/오프라인 상태에서 2건 모두 복용 완료로 임시 저장했습니다\./),
    ).toBeInTheDocument();
    expect(batchSpy).not.toHaveBeenCalled();

    const queued = readOfflineIntakeQueue();
    expect(queued).toHaveLength(2);
    expect(queued.map((item) => item.logId)).toEqual([8101, 8102]);
    expect(queued[0]?.actualTakenAt).toBe(queued[1]?.actualTakenAt);
    expect(screen.getAllByText(OFFLINE_QUEUED_BADGE_TEXT)).toHaveLength(2);
  });

  it('CAREGIVER_TAKEN_ALERT 딥링크 전달 시 대리 복약 완료 안내 배너를 표시한다', async () => {
    const checklist = createChecklist([
      {
        logId: 8201,
        scheduleId: 421,
        medicationId: 221,
        medicationDisplayName: '아침 약',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-19T08:00:00+09:00',
        status: 'TAKEN',
        actualTakenAt: '2026-11-19T08:05:00+09:00',
        checkedByUserName: '홍길동',
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);

    renderSection(false, {
      highlightLogId: 8201,
      highlightLogIds: [8201],
      notificationType: 'CAREGIVER_TAKEN_ALERT',
      checkedByUserName: '홍길동',
    });

    const banner = await screen.findByRole('region', { name: '대리 복약 완료 알림 안내' });
    expect(banner).toHaveTextContent('홍길동님이 복약 완료를 기록했습니다.');
    const cardTitle = await screen.findByRole('heading', { name: '아침 약' });
    expect(cardTitle.closest('[data-highlighted="true"]')).not.toBeNull();
  });

  it('외용제(연고·크림·패치 등)는 "사용했어요" 라벨을 표시하고 경구제와 혼합된 시간대 일괄 버튼은 "모두 완료했어요"로 분기한다', async () => {
    const checklist = createChecklist([
      {
        logId: 9101,
        scheduleId: 501,
        medicationId: 301,
        medicationDisplayName: '비판텐 연고',
        medicationGroupName: '외용제(연고·크림)',
        dosageAmount: 1,
        dosageUnit: 'APPLY',
        administrationRoute: 'TOPICAL',
        timeSlot: 'MORNING',
        mealTiming: 'ANYTIME',
        scheduledDateTime: '2026-11-20T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 9102,
        scheduleId: 502,
        medicationId: 302,
        medicationDisplayName: '타이레놀정 500mg',
        medicationGroupName: '감기약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        administrationRoute: 'ORAL',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-20T08:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);

    renderSection(true);

    expect(await screen.findByText('비판텐 연고')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '사용했어요' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '먹었어요' })).toBeInTheDocument();
    expect(screen.getByText(/1회 사용량: 1 회 도포/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2건 모두 완료했어요' })).toBeInTheDocument();
  });

  it('단건 먹었어요 클릭 시 서버 응답 전 0ms 낙관적 반영되고, 서버 500 실패 시 이전 상태로 자동 롤백된다', async () => {
    const checklist = createChecklist([
      {
        logId: 5001,
        scheduleId: 301,
        medicationId: 201,
        medicationDisplayName: '아침 혈압약',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    let rejectPatch: (reason?: unknown) => void = () => {};
    vi.spyOn(intakeService, 'updateIntakeStatus').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectPatch = reject;
        }),
    );

    renderSection(true);
    await screen.findByText('아침 혈압약');

    // 클릭 직후(Promise 미해결 상태) 0ms 낙관적 UI로 복용 취소 버튼과 완료 카운트가 즉시 표시됨
    fireEvent.click(screen.getByRole('button', { name: '먹었어요' }));

    expect(await screen.findByRole('button', { name: '복용 취소' })).toBeInTheDocument();

    // 서버 500 오류 발생 시 이전 PENDING 상태('먹었어요' 버튼)로 자동 롤백
    rejectPatch(
      new ApiError({
        status: 500,
        code: ErrorCode.COMMON_INTERNAL_ERROR,
        message: '서버 내부 오류',
      }),
    );

    expect(await screen.findByRole('button', { name: '먹었어요' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      '일시적인 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    );
  });

  it('일괄 모두 먹었어요 클릭 시 응답 전 0ms 낙관적 반영되며 오프라인 큐 분기와 충돌 없이 공존한다', async () => {
    const checklist = createChecklist([
      {
        logId: 6001,
        scheduleId: 401,
        medicationId: 201,
        medicationDisplayName: '아침 약 A',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 6002,
        scheduleId: 402,
        medicationId: 202,
        medicationDisplayName: '아침 약 B',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);
    let rejectBatch: (reason?: unknown) => void = () => {};
    vi.spyOn(intakeService, 'batchUpdateIntakeStatus').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectBatch = reject;
        }),
    );

    renderSection(true);
    await screen.findByText('아침 약 A');

    fireEvent.click(screen.getByRole('button', { name: '2건 모두 먹었어요' }));
    // 응답 전 즉시 2건 모두 복용 취소 상태로 전환
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(2);
    });

    // 일시 네트워크 장애(503) → 오프라인 큐 적재로 전환되어 배지 노출 및 상태 유지
    rejectBatch(
      new ApiError({
        status: 503,
        code: TransientErrorCode.HTTP_503,
        message: 'Service Unavailable',
      }),
    );

    await waitFor(() => {
      expect(screen.getAllByText(OFFLINE_QUEUED_BADGE_TEXT)).toHaveLength(2);
    });
    expect(readOfflineIntakeQueue()).toHaveLength(2);
  });

  it('오늘의 복약에서 지연 Promise 2건 연속 클릭 시 타 약물 비잠금·0ms 반영되고, 부분 500 실패 시 해당 logId만 롤백하며 최종 완료 시 1회만 무효화한다', async () => {
    const checklist = createChecklist([
      {
        logId: 7001,
        scheduleId: 401,
        medicationId: 201,
        medicationDisplayName: '아침 혈압약',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 7002,
        scheduleId: 402,
        medicationId: 202,
        medicationDisplayName: '점심 비타민D',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'CAPSULE',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T12:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);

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

    const { invalidateSpy } = renderSection(true);
    await screen.findByText('아침 혈압약');

    const takenButtons = screen.getAllByRole('button', { name: '먹었어요' });
    expect(takenButtons).toHaveLength(2);

    // 7001 클릭 직후 7002 버튼은 잠기지 않고 즉시 연속 클릭 가능
    fireEvent.click(takenButtons[0]);
    expect(takenButtons[1]).toBeEnabled();
    fireEvent.click(takenButtons[1]);

    // 2건 모두 0ms 즉시 TAKEN 반영
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(2);
    });

    // 7001만 500 실패 → 7001만 PENDING 복원, 7002는 TAKEN 유지, 진행 중 1건 남았으므로 무효화 미실행
    deferred.get(7001)!.reject(
      new ApiError({
        status: 500,
        code: ErrorCode.COMMON_INTERNAL_ERROR,
        message: '서버 오류',
      }),
    );

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '먹었어요' })).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(1);
    });
    expect(invalidateSpy).not.toHaveBeenCalled();

    // 7002 최종 성공 → 진행 중 0건 도달 시점에 1회만 invalidateQueries 실행
    deferred.get(7002)!.resolve({
      logId: 7002,
      previousStatus: 'PENDING',
      currentStatus: 'TAKEN',
      actualTakenAt: '2026-11-27T12:31:00+09:00',
      checkedByUserId: 1,
      checkedByUserName: '홍길동',
      medicationRemainingQuantity: 19,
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

  it('아침 섹션 일괄 복용 중에도 점심 섹션 약물 버튼은 잠기지 않고 즉시 클릭할 수 있다', async () => {
    const checklist = createChecklist([
      {
        logId: 7101,
        scheduleId: 411,
        medicationId: 211,
        medicationDisplayName: '아침 약 1',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 7102,
        scheduleId: 412,
        medicationId: 212,
        medicationDisplayName: '아침 약 2',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        timeSlot: 'MORNING',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T08:00:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
      {
        logId: 7103,
        scheduleId: 413,
        medicationId: 213,
        medicationDisplayName: '점심 약 1',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'CAPSULE',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        scheduledDateTime: '2026-11-27T12:30:00+09:00',
        status: 'PENDING',
        actualTakenAt: null,
        checkedByUserName: null,
        snoozeCount: 0,
        nextSnoozeAt: null,
        note: null,
      },
    ]);

    vi.spyOn(intakeService, 'getIntakeLogs').mockResolvedValue(checklist);

    let resolveBatch: (
      value: Awaited<ReturnType<typeof intakeService.batchUpdateIntakeStatus>>,
    ) => void = () => {};
    vi.spyOn(intakeService, 'batchUpdateIntakeStatus').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveBatch = resolve;
        }),
    );

    let resolveLunch: (
      value: Awaited<ReturnType<typeof intakeService.updateIntakeStatus>>,
    ) => void = () => {};
    const singleSpy = vi.spyOn(intakeService, 'updateIntakeStatus').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLunch = resolve;
        }),
    );

    const { invalidateSpy } = renderSection(true);
    const batchButton = await screen.findByRole('button', { name: '2건 모두 먹었어요' });
    fireEvent.click(batchButton);

    // 아침 2건은 즉시 복용 취소(잠금)로 전환되고, 점심 1건의 '먹었어요' 버튼은 비잠금 유지
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(2);
    });
    const lunchButton = screen.getByRole('button', { name: '먹었어요' });
    expect(lunchButton).toBeEnabled();

    fireEvent.click(lunchButton);
    await waitFor(() => {
      expect(singleSpy).toHaveBeenCalledWith(12, 7103, { status: 'TAKEN' });
      expect(screen.getAllByRole('button', { name: '복용 취소' })).toHaveLength(3);
    });

    resolveBatch({
      targetStatus: 'TAKEN',
      updatedCount: 2,
      skippedCount: 0,
      items: [
        {
          logId: 7101,
          previousStatus: 'PENDING',
          currentStatus: 'TAKEN',
          alreadyUpdated: false,
          medicationRemainingQuantity: 29,
          lowStockWarning: false,
        },
        {
          logId: 7102,
          previousStatus: 'PENDING',
          currentStatus: 'TAKEN',
          alreadyUpdated: false,
          medicationRemainingQuantity: 29,
          lowStockWarning: false,
        },
      ],
    });
    await Promise.resolve();
    expect(invalidateSpy).not.toHaveBeenCalled();

    resolveLunch({
      logId: 7103,
      previousStatus: 'PENDING',
      currentStatus: 'TAKEN',
      actualTakenAt: '2026-11-27T12:31:00+09:00',
      checkedByUserId: 1,
      checkedByUserName: '홍길동',
      medicationRemainingQuantity: 19,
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
