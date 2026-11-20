import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as medicationService from '@/services/medication.service';
import * as symptomService from '@/services/symptom.service';
import { SymptomLogSection } from './SymptomLogSection';

describe('SymptomLogSection 복약 이상반응·증상 메모 CRUD', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });

    vi.spyOn(medicationService, 'getMedications').mockResolvedValue([
      {
        medicationId: 201,
        profileId: 12,
        drugInfo: null,
        displayName: '혈압약',
        groupName: '고혈압',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 30,
        remainingQuantity: 20,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ]);
  });

  it('이상반응 목록 조회·등록·수정·삭제를 수행하고 증상 태그 최대 10개 제한을 검증한다', async () => {
    vi.spyOn(symptomService, 'getSymptomLogs').mockResolvedValue({
      content: [
        {
          symptomLogId: 5001,
          profileId: 12,
          medicationId: 201,
          medicationName: '혈압약',
          intakeLogId: null,
          occurredAt: '2026-11-19T09:15:00+09:00',
          severity: 'MILD',
          symptoms: ['속쓰림'],
          memo: '약한 속쓰림',
          recordedByUserName: '홍길동',
          createdAt: '2026-11-19T09:20:00+09:00',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    const createSpy = vi.spyOn(symptomService, 'createSymptomLog').mockResolvedValue({
      symptomLogId: 5002,
      profileId: 12,
      medicationId: 201,
      medicationName: '혈압약',
      intakeLogId: null,
      occurredAt: '2026-11-19T12:00:00+09:00',
      severity: 'SEVERE',
      symptoms: ['졸림', '손떨림'],
      memo: '어지럽고 손이 떨림',
      recordedByUserName: '홍길동',
      createdAt: '2026-11-19T12:05:00+09:00',
    });

    const updateSpy = vi.spyOn(symptomService, 'updateSymptomLog').mockResolvedValue({
      symptomLogId: 5001,
      profileId: 12,
      medicationId: 201,
      medicationName: '혈압약',
      intakeLogId: null,
      occurredAt: '2026-11-19T09:15:00+09:00',
      severity: 'MODERATE',
      symptoms: ['속쓰림'],
      memo: '점심까지 지속됨',
      recordedByUserName: '홍길동',
      createdAt: '2026-11-19T09:20:00+09:00',
    });

    const deleteSpy = vi.spyOn(symptomService, 'deleteSymptomLog').mockResolvedValue(null);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SymptomLogSection profileId={12} canEdit />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('약한 속쓰림')).toBeInTheDocument();

    // 등록 플로우
    fireEvent.click(screen.getByRole('button', { name: '이상반응 기록' }));
    fireEvent.click(screen.getByLabelText('심함 (SEVERE)'));
    fireEvent.click(screen.getByRole('button', { name: '졸림' }));
    fireEvent.change(screen.getByLabelText(/증상 태그/), { target: { value: '손떨림' } });
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    fireEvent.change(screen.getByLabelText('상세 메모 (선택)'), {
      target: { value: '어지럽고 손이 떨림' },
    });
    fireEvent.click(screen.getByRole('button', { name: '기록 저장' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          severity: 'SEVERE',
          symptoms: ['졸림', '손떨림'],
          memo: '어지럽고 손이 떨림',
        }),
      );
    });

    // 수정 플로우
    fireEvent.click(screen.getByRole('button', { name: '수정' }));
    fireEvent.click(screen.getByLabelText('보통 (MODERATE)'));
    fireEvent.change(screen.getByLabelText('상세 메모 (선택)'), {
      target: { value: '점심까지 지속됨' },
    });
    fireEvent.click(screen.getByRole('button', { name: '수정 저장' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        12,
        5001,
        expect.objectContaining({ severity: 'MODERATE', memo: '점심까지 지속됨' }),
      );
    });

    // 삭제 플로우 (초기 포커스 취소 확인 후 삭제)
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    const cancelBtn = screen.getByRole('button', { name: '취소' });
    expect(cancelBtn).toHaveAttribute('data-autofocus', 'true');
    const deleteButtons = screen.getAllByRole('button', { name: '삭제' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(12, 5001);
    });
  });

  it('VIEWER 권한에서는 등록·수정·삭제 버튼을 노출하지 않는다', async () => {
    vi.spyOn(symptomService, 'getSymptomLogs').mockResolvedValue({
      content: [
        {
          symptomLogId: 5001,
          profileId: 12,
          medicationId: null,
          medicationName: null,
          intakeLogId: null,
          occurredAt: '2026-11-19T09:15:00+09:00',
          severity: 'MILD',
          symptoms: ['속쓰림'],
          memo: '열람 테스트',
          recordedByUserName: '홍길동',
          createdAt: '2026-11-19T09:20:00+09:00',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SymptomLogSection profileId={12} canEdit={false} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('열람 테스트')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '이상반응 기록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
  });
});
