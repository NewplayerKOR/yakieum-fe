import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as drugService from '@/services/drug.service';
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

  it('_ 포함 미매칭 항목의 표시명을 정제하고 [식약처 다시 찾기] 선택 시 itemSeq 연결 및 DUR 재점검을 수행한다', async () => {
    vi.spyOn(medicationService, 'createPrescriptionOcrDraft').mockResolvedValueOnce({
      provider: 'MOCK',
      items: [
        {
          rawMedicationName: '타이레놀정_500mg',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          dailyDoseCount: 3,
          durationDays: 3,
          suggestedTimeSlots: ['MORNING'],
          confidence: 0.88,
          matchedDrug: null,
        },
      ],
      durCheck: null,
    });

    const searchSpy = vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람(아세트아미노펜)',
          entpName: '한국존슨앤드존슨판매(유)',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: null,
          efcyQesitm: null,
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    const durCheckSpy = vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 0,
      hasDangerWarning: true,
      hasWarning: true,
      consultationNotice: '재점검 결과 주의 경고가 감지되었습니다.',
      conflicts: [
        {
          type: 'EFFICACY_DUPLICATION',
          severity: 'WARNING',
          sourceItemSeq: '202106092',
          sourceItemName: '타이레놀정500밀리그람(아세트아미노펜)',
          targetMedicationId: null,
          targetItemSeq: '200001111',
          targetItemName: '게보린정',
          existingMedication: true,
          message: '동일 효능군 중복 복용 주의',
        },
      ],
      items: [],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <PrescriptionOcrModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          onRegistered={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const fileInput = screen.getByLabelText('처방전·약봉투 이미지 파일 선택');
    fireEvent.change(fileInput, {
      target: { files: [new File(['png'], 'rx.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: '처방전 분석 시작' }));

    expect(await screen.findByDisplayValue('타이레놀정 500mg')).toBeInTheDocument();
    expect(screen.getByText('OCR 원본: 타이레놀정_500mg')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '식약처 다시 찾기' }));
    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith('타이레놀정 500mg', 0, 5);
    });

    expect(await screen.findByText('타이레놀정500밀리그람(아세트아미노펜)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '연결' }));

    await waitFor(() => {
      expect(durCheckSpy).toHaveBeenCalledWith(12, {
        itemSeqs: ['202106092'],
        includeActiveMedications: true,
      });
    });

    expect(await screen.findByText('식약처 매칭됨 · 일반의약품')).toBeInTheDocument();
    expect(screen.getByText(/DUR 교차 충돌 1건이 감지되었습니다/)).toBeInTheDocument();
  });

  it('약물 카드별 WarningBadges·안전 배지·점검 제외 배지, [선택 약물 DUR 다시 점검] 및 위험 경고 시 저장 전 확인 모달을 동작시킨다', async () => {
    vi.spyOn(medicationService, 'createPrescriptionOcrDraft').mockResolvedValueOnce({
      provider: 'MOCK',
      items: [
        {
          rawMedicationName: '리피토정10밀리그램',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          dailyDoseCount: 1,
          durationDays: 7,
          suggestedTimeSlots: ['MORNING'],
          confidence: 0.96,
          matchedDrug: {
            itemSeq: '200001234',
            itemName: '리피토정10밀리그램',
            entpName: '한국화이자',
            etcOtcName: '전문의약품',
          },
        },
        {
          rawMedicationName: '타이레놀정500밀리그람',
          dosageAmount: 1,
          dosageUnit: 'TABLET',
          dailyDoseCount: 2,
          durationDays: 3,
          suggestedTimeSlots: ['MORNING'],
          confidence: 0.92,
          matchedDrug: {
            itemSeq: '202106092',
            itemName: '타이레놀정500밀리그람',
            entpName: '한국얀센',
            etcOtcName: '일반의약품',
          },
        },
        {
          rawMedicationName: '병원조제시럽_특수',
          dosageAmount: 5,
          dosageUnit: 'ML',
          dailyDoseCount: 2,
          durationDays: 3,
          suggestedTimeSlots: ['DINNER'],
          confidence: 0.81,
          matchedDrug: null,
        },
      ],
      durCheck: {
        profileId: 12,
        checkedCount: 2,
        activeMedicationCount: 1,
        hasDangerWarning: true,
        hasWarning: true,
        consultationNotice: '금기 경고가 감지되었습니다.',
        conflicts: [],
        items: [
          {
            itemSeq: '200001234',
            itemName: '리피토정10밀리그램',
            etcOtcName: '전문의약품',
            warnings: [
              {
                type: 'PREGNANCY_CONTRAINDICATION',
                severity: 'DANGER',
                source: 'DUR',
                target: 'PREGNANCY',
                message: '임부금기 의약품입니다.',
                conflictingMedicationId: null,
                conflictingItemSeq: null,
                conflictingItemName: null,
              },
            ],
          },
          {
            itemSeq: '202106092',
            itemName: '타이레놀정500밀리그람',
            etcOtcName: '일반의약품',
            warnings: [],
          },
        ],
      },
    });

    const durCheckSpy = vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 2,
      activeMedicationCount: 1,
      hasDangerWarning: true,
      hasWarning: true,
      consultationNotice: '재점검 후에도 임부금기 경고가 유지됩니다.',
      conflicts: [],
      items: [
        {
          itemSeq: '200001234',
          itemName: '리피토정10밀리그램',
          etcOtcName: '전문의약품',
          warnings: [
            {
              type: 'PREGNANCY_CONTRAINDICATION',
              severity: 'DANGER',
              source: 'DUR',
              target: 'PREGNANCY',
              message: '임부금기 의약품입니다.',
              conflictingMedicationId: null,
              conflictingItemSeq: null,
              conflictingItemName: null,
            },
          ],
        },
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    const createMedSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValue({
      medicationId: 801,
      profileId: 12,
      drugInfo: null,
      displayName: '리피토정10밀리그램',
      groupName: null,
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 7,
      remainingQuantity: 7,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });
    vi.spyOn(scheduleService, 'createSchedulesBatch').mockResolvedValue({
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

    fireEvent.change(screen.getByLabelText('처방전·약봉투 이미지 파일 선택'), {
      target: { files: [new File(['png'], 'rx.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: '처방전 분석 시작' }));

    // 상단 요약 배지 확인
    expect(await screen.findByText('식약처 매칭(점검 포함) 2건')).toBeInTheDocument();
    expect(screen.getByText('미매칭(수기 초안 · 점검 제외) 1건')).toBeInTheDocument();

    // 카드별 DUR 결과 확인: 1) WarningBadges(임부금기) 2) DUR 금기·주의 없음 3) 식약처 미연결 — DUR 점검 제외
    expect(screen.getByText('임부금기 의약품입니다.')).toBeInTheDocument();
    expect(screen.getByText('DUR 금기·주의 없음')).toBeInTheDocument();
    expect(
      screen.getByText("식약처 미연결 — DUR 점검 제외 ('식약처 다시 찾기'로 연결 시 점검 가능)"),
    ).toBeInTheDocument();

    // [선택 약물 DUR 다시 점검] 실행
    fireEvent.click(screen.getByRole('button', { name: '선택 약물 DUR 다시 점검' }));
    await waitFor(() => {
      expect(durCheckSpy).toHaveBeenCalledWith(12, {
        itemSeqs: ['200001234', '202106092'],
        includeActiveMedications: true,
      });
    });

    // 위험(금기) 경고가 있으므로 일괄 등록 클릭 시 바로 저장되지 않고 확인 모달이 먼저 열린다
    fireEvent.click(screen.getByRole('button', { name: '선택 약물·스케줄 일괄 등록' }));
    expect(createMedSpy).not.toHaveBeenCalled();

    const confirmDialog = await screen.findByRole('dialog', {
      name: '처방전 DUR 금기(위험) 경고 확인',
    });
    expect(confirmDialog).toHaveAttribute('open');

    fireEvent.click(screen.getByRole('button', { name: '위험 인지 후 일괄 등록' }));

    await waitFor(() => {
      expect(createMedSpy).toHaveBeenCalledTimes(3);
      expect(onRegistered).toHaveBeenCalledWith({
        medicationCount: 3,
        scheduleCount: 3,
        failedNames: [],
      });
    });
  });
});
