import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as medicationService from '@/services/medication.service';
import type { Medication } from '@/services/medication.service';
import { MedicationRefillModal } from './MedicationRefillModal';

const TARGET_MED: Medication = {
  medicationId: 201,
  profileId: 12,
  drugInfo: null,
  displayName: '혈압약',
  groupName: '고혈압',
  dosageAmount: 1,
  dosageUnit: 'TABLET',
  totalQuantity: 30,
  remainingQuantity: 2,
  lowStockWarning: true,
  instructionsMemo: null,
  active: true,
  warnings: [],
  daysRemaining: 2,
  estimatedDepletionDate: '2026-11-21',
};

describe('MedicationRefillModal 약물 리필 등록 및 이력 조회', () => {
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

  it('리필 이력을 조회하고 신규 리필 수량을 등록해 결과를 안내한다', async () => {
    vi.spyOn(medicationService, 'getMedicationRefills').mockResolvedValue([
      {
        refillLogId: 4000,
        medicationId: 201,
        addedQuantity: 30,
        previousRemaining: 1,
        newRemaining: 31,
        daysRemaining: 31,
        estimatedDepletionDate: '2026-10-20',
        recordedByUserName: '홍길동',
        memo: '이전 정기 처방',
        refilledAt: '2026-10-19T10:00:00+09:00',
      },
    ]);

    const refillSpy = vi.spyOn(medicationService, 'refillMedication').mockResolvedValue({
      refillLogId: 4001,
      medicationId: 201,
      addedQuantity: 30,
      previousRemaining: 2,
      newRemaining: 32,
      daysRemaining: 32,
      estimatedDepletionDate: '2026-12-21',
      recordedByUserName: '홍길동',
      memo: '내과 정기 재처방',
      refilledAt: '2026-11-19T15:00:00+09:00',
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MedicationRefillModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          medication={TARGET_MED}
          canEdit
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/이전 정기 처방/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/보충 수량/), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('메모 (선택)'), {
      target: { value: '내과 정기 재처방' },
    });
    fireEvent.click(screen.getByRole('button', { name: '리필 수량 추가' }));

    await waitFor(() => {
      expect(refillSpy).toHaveBeenCalledWith(12, 201, {
        addedQuantity: 30,
        updateTotalQuantity: true,
        memo: '내과 정기 재처방',
      });
      expect(screen.getByRole('status')).toHaveTextContent('30정 보충 완료');
      expect(screen.getByRole('status')).toHaveTextContent('D-32');
    });
  });

  it('VIEWER 권한에서는 리필 등록 폼을 숨기고 열람 전용 안내만 표시한다', async () => {
    vi.spyOn(medicationService, 'getMedicationRefills').mockResolvedValue([]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MedicationRefillModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          medication={TARGET_MED}
          canEdit={false}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/열람 전용\(VIEWER\) 권한/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '리필 수량 추가' })).not.toBeInTheDocument();
  });
});
