import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as medicationService from '@/services/medication.service';
import { MAX_OCR_FILE_SIZE_BYTES, validateOcrImageFile } from '@/services/medication.service';
import * as scheduleService from '@/services/schedule.service';
import { ApiError, ErrorCode } from '@/types/error-codes';
import { PrescriptionOcrModal } from './PrescriptionOcrModal';

describe('PrescriptionOcrModal 처방전·약봉투 OCR 초안 등록', () => {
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

  it('MIME 형식(jpeg/png/webp) 및 10MB 크기 제한을 클라이언트에서 사전 검증한다', () => {
    const pdfFile = new File(['dummy'], 'rx.pdf', { type: 'application/pdf' });
    expect(validateOcrImageFile(pdfFile)).toContain('JPG, PNG, WEBP');

    const hugeFile = new File(['a'], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(hugeFile, 'size', { value: MAX_OCR_FILE_SIZE_BYTES + 1 });
    expect(validateOcrImageFile(hugeFile)).toContain('10MB');

    const validFile = new File(['image-bytes'], 'rx.png', { type: 'image/png' });
    expect(validateOcrImageFile(validFile)).toBeNull();
  });

  it('OCR 분석 오류(OCR_EXTERNAL_API_ERROR)를 안내하고 성공 시 초안 수정 후 약물 + schedules/batch 일괄 등록을 완료한다', async () => {
    const ocrSpy = vi
      .spyOn(medicationService, 'createPrescriptionOcrDraft')
      .mockRejectedValueOnce(
        new ApiError({
          status: 502,
          code: ErrorCode.OCR_EXTERNAL_API_ERROR,
          message: 'OCR timeout',
        }),
      )
      .mockResolvedValueOnce({
        provider: 'MOCK',
        items: [
          {
            rawMedicationName: '타이레놀정 500mg',
            dosageAmount: 1,
            dosageUnit: 'TABLET',
            dailyDoseCount: 3,
            durationDays: 3,
            suggestedTimeSlots: ['MORNING', 'LUNCH', 'DINNER'],
            confidence: 0.94,
            matchedDrug: {
              itemSeq: '202106092',
              itemName: '타이레놀정500밀리그람(아세트아미노펜)',
              entpName: '한국존슨앤드존슨판매(유)',
              etcOtcName: '일반의약품',
            },
          },
        ],
        durCheck: {
          profileId: 12,
          checkedCount: 1,
          activeMedicationCount: 1,
          hasDangerWarning: false,
          hasWarning: true,
          consultationNotice: '담당 의사 또는 약사와 상담하세요.',
          conflicts: [],
          items: [],
        },
      });

    const createMedSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValue({
      medicationId: 701,
      profileId: 12,
      drugInfo: null,
      displayName: '감기 타이레놀',
      groupName: '감기약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 9,
      remainingQuantity: 9,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    const batchSchedSpy = vi.spyOn(scheduleService, 'createSchedulesBatch').mockResolvedValue({
      createdCount: 3,
      schedules: [],
    });

    const onRegistered = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <PrescriptionOcrModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          onRegistered={onRegistered}
        />
      </QueryClientProvider>,
    );

    const fileInput = screen.getByLabelText('처방전·약봉투 이미지 파일 선택');
    const validFile = new File(['png-bytes'], 'prescription.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    // 1차 시도: OCR_EXTERNAL_API_ERROR
    fireEvent.click(screen.getByRole('button', { name: '처방전 분석 시작' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '처방전 분석 서버 연동에 실패했습니다. 잠시 후 다시 시도해 주세요.',
    );

    // 2차 시도: 성공 및 초안 수정 후 일괄 저장
    fireEvent.click(screen.getByRole('button', { name: '처방전 분석 시작' }));
    expect(await screen.findByText(/1건의 약물 초안을 추출했습니다\./)).toBeInTheDocument();
    expect(screen.getByText('신뢰도 94%')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('일괄 복용 그룹명 (선택)'), {
      target: { value: '감기약' },
    });
    fireEvent.change(screen.getByLabelText('약물 표시명'), {
      target: { value: '감기 타이레놀' },
    });

    fireEvent.click(screen.getByRole('button', { name: '선택 약물·스케줄 일괄 등록' }));

    await waitFor(() => {
      expect(ocrSpy).toHaveBeenCalledTimes(2);
      expect(createMedSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          itemSeq: '202106092',
          displayName: '감기 타이레놀',
          groupName: '감기약',
          totalQuantity: 9,
          remainingQuantity: 9,
        }),
      );
      expect(batchSchedSpy).toHaveBeenCalledWith(
        12,
        expect.objectContaining({
          schedules: expect.arrayContaining([
            expect.objectContaining({ medicationId: 701, timeSlot: 'MORNING' }),
            expect.objectContaining({ medicationId: 701, timeSlot: 'LUNCH' }),
            expect.objectContaining({ medicationId: 701, timeSlot: 'DINNER' }),
          ]),
        }),
      );
      expect(onRegistered).toHaveBeenCalledWith({
        medicationCount: 1,
        scheduleCount: 3,
        failedNames: [],
      });
    });
  });
});
