import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as intakeService from '@/services/intake.service';
import type { Medication } from '@/services/medication.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { PrnIntakeSection } from './PrnIntakeSection';

const PRN_MED: Medication = {
  medicationId: 205,
  profileId: 12,
  drugInfo: null,
  displayName: '타이레놀정 500mg',
  groupName: '상비약',
  dosageAmount: 1,
  dosageUnit: 'TABLET',
  totalQuantity: 10,
  remainingQuantity: 9,
  lowStockWarning: false,
  instructionsMemo: '두통 시 복용',
  active: true,
  warnings: [],
  prn: true,
  minIntervalHours: 4,
  maxDailyDoses: 4,
};

describe('PrnIntakeSection PRN 안전 가드 및 복용 기록·삭제', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
  });

  it('409 PRN_SAFETY_GUARD_TRIGGERED 시 안전 가드 모달("취소" 초기 포커스)을 띄우고 명시적 확인 시 force: true로 재요청하며 삭제(수량 복원)를 처리한다', async () => {
    vi.spyOn(intakeService, 'getPrnIntakeLogs').mockResolvedValue([
      {
        prnLogId: 3001,
        profileId: 12,
        medicationId: 205,
        medicationName: '타이레놀정 500mg',
        medicationGroupName: '상비약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        takenAt: '2026-11-19T14:20:00+09:00',
        checkedByUserName: '홍길동',
        note: '두통 증상으로 복용',
        safetyOverride: false,
        remainingQuantity: 9,
      },
    ]);

    const createSpy = vi
      .spyOn(intakeService, 'createPrnIntakeLog')
      .mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: ErrorCode.PRN_SAFETY_GUARD_TRIGGERED,
          message: '최소 복용 간격(4시간)이 아직 경과하지 않았습니다.',
        }),
      )
      .mockResolvedValueOnce({
        prnLogId: 3002,
        profileId: 12,
        medicationId: 205,
        medicationName: '타이레놀정 500mg',
        medicationGroupName: '상비약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        takenAt: '2026-11-19T15:00:00+09:00',
        checkedByUserName: '홍길동',
        note: '심한 두통',
        safetyOverride: true,
        remainingQuantity: 8,
      });

    const deleteSpy = vi.spyOn(intakeService, 'deletePrnIntakeLog').mockResolvedValue(null);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <PrnIntakeSection
          profileId={12}
          selectedDate="2026-11-19"
          canEdit
          medications={[PRN_MED]}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('두통 증상으로 복용')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('복용 사유 / 메모 (선택)'), {
      target: { value: '심한 두통' },
    });
    fireEvent.click(screen.getByRole('button', { name: '필요시 복용 기록' }));

    expect(
      await screen.findByText('최소 복용 간격(4시간)이 아직 경과하지 않았습니다.'),
    ).toBeInTheDocument();
    const cancelBtn = screen.getByRole('button', { name: '취소' });
    expect(cancelBtn).toHaveAttribute('data-autofocus', 'true');
    expect(document.activeElement).toBe(cancelBtn);

    fireEvent.click(screen.getByRole('button', { name: '그래도 복용 기록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenNthCalledWith(
        1,
        12,
        expect.objectContaining({ medicationId: 205, force: false }),
      );
      expect(createSpy).toHaveBeenNthCalledWith(
        2,
        12,
        expect.objectContaining({ medicationId: 205, force: true }),
      );
      expect(screen.getByRole('status')).toHaveTextContent('안전 가드 확인 후 기록됨');
    });

    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(12, 3001);
      expect(screen.getByRole('status')).toHaveTextContent('잔여 수량을 복원했습니다.');
    });
  });

  it('VIEWER 권한에서는 PRN 등록 폼과 삭제 버튼을 노출하지 않는다', async () => {
    vi.spyOn(intakeService, 'getPrnIntakeLogs').mockResolvedValue([
      {
        prnLogId: 3001,
        profileId: 12,
        medicationId: 205,
        medicationName: '타이레놀정 500mg',
        medicationGroupName: null,
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        takenAt: '2026-11-19T14:20:00+09:00',
        checkedByUserName: '홍길동',
        note: null,
        safetyOverride: false,
        remainingQuantity: 9,
      },
    ]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <PrnIntakeSection
          profileId={12}
          selectedDate="2026-11-19"
          canEdit={false}
          medications={[PRN_MED]}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('타이레놀정 500mg')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '필요시 복용 기록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });

  it('공백 없는 긴 약물명도 flex-wrap 내부에서 min-w-0 max-w-full break-words로 줄바꿈되며 remainingQuantity undefined 시 잔여 문구를 숨긴다', async () => {
    const longMedicationName = '타이레놀8시간이알서방정650밀리그램(아세트아미노펜)';
    vi.spyOn(intakeService, 'getPrnIntakeLogs').mockResolvedValue([
      {
        prnLogId: 3009,
        profileId: 12,
        medicationId: 205,
        medicationName: longMedicationName,
        medicationGroupName: '상비약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        takenAt: '2026-11-19T14:20:00+09:00',
        checkedByUserName: '홍길동',
        note: null,
        safetyOverride: false,
        remainingQuantity: undefined as unknown as null,
      },
    ]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <PrnIntakeSection
          profileId={12}
          selectedDate="2026-11-19"
          canEdit={false}
          medications={[PRN_MED]}
        />
      </QueryClientProvider>,
    );

    const nameEl = await screen.findByText(longMedicationName);
    expect(nameEl).toHaveClass('min-w-0', 'max-w-full', 'break-words');
    expect(nameEl.parentElement).toHaveClass('min-w-0', 'flex-wrap');
    expect(screen.queryByText(/잔여/)).not.toBeInTheDocument();
  });
});
