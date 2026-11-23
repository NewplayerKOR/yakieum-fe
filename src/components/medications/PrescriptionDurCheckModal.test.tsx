import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrescriptionDurCheckModal } from '@/components/medications/PrescriptionDurCheckModal';
import * as drugService from '@/services/drug.service';
import * as medicationService from '@/services/medication.service';

function renderDurCheckModal(props?: {
  canEdit?: boolean;
  onSelectDrugForRegistration?: (drug: drugService.DrugDetail) => void;
  onBatchRegistered?: (count: number, failed: string[]) => void;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onOpenChange = vi.fn();
  const onSelectDrugForRegistration = props?.onSelectDrugForRegistration ?? vi.fn();
  const onBatchRegistered = props?.onBatchRegistered ?? vi.fn();

  render(
    <QueryClientProvider client={queryClient}>
      <PrescriptionDurCheckModal
        open
        onOpenChange={onOpenChange}
        profileId={12}
        canEdit={props?.canEdit ?? true}
        onSelectDrugForRegistration={onSelectDrugForRegistration}
        onBatchRegistered={onBatchRegistered}
      />
    </QueryClientProvider>,
  );

  return { onOpenChange, onSelectDrugForRegistration, onBatchRegistered };
}

describe('PrescriptionDurCheckModal 다건 DUR 일괄 사전 체크 및 권한·재확인 플로우', () => {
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

  it('VIEWER 권한도 검색 후 최대 20건 제한 내 품목을 담아 dur-check를 실행하고 이미지·교차 충돌·상담 문구를 확인하되 등록 버튼은 노출되지 않는다', async () => {
    const twentyOneItems = Array.from({ length: 21 }, (_, idx) => ({
      drugCacheId: idx + 1,
      itemSeq: `SEQ-${idx + 1}`,
      itemName: `테스트약-${idx + 1}`,
      entpName: '테스트제약',
      etcOtcName: idx === 0 ? '전문의약품' : '일반의약품',
      mainIngredient: '테스트성분',
      chart: null,
      efcyQesitm: null,
      itemImageUrl: idx === 0 ? 'https://example.com/pill-1.png' : null,
      dataSource: 'PERMIT_INFO' as const,
    }));

    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: twentyOneItems,
      page: 0,
      size: 10,
      totalElements: 21,
      totalPages: 1,
      hasNext: false,
    });

    const durSpy = vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 2,
      activeMedicationCount: 3,
      hasDangerWarning: true,
      hasWarning: true,
      consultationNotice:
        '금기·주의가 감지된 의약품은 임의로 복용하거나 중단하지 말고, 처방·복용 전 반드시 담당 의사 또는 약사와 상담하세요.',
      conflicts: [
        {
          type: 'CONCOMITANT_CONTRAINDICATION',
          severity: 'DANGER',
          sourceItemSeq: 'SEQ-1',
          sourceItemName: '테스트약-1',
          targetMedicationId: 205,
          targetItemSeq: '201900123',
          targetItemName: '스포라녹스캡슐',
          existingMedication: true,
          message: '기존 복용 약물과 병용금기입니다.',
        },
        {
          type: 'EFFICACY_DUPLICATION',
          severity: 'WARNING',
          sourceItemSeq: 'SEQ-1',
          sourceItemName: '테스트약-1',
          targetMedicationId: null,
          targetItemSeq: 'SEQ-2',
          targetItemName: '테스트약-2',
          existingMedication: false,
          message: '동시 점검 처방 약물 간 효능군이 중복됩니다.',
        },
      ],
      items: [
        {
          itemSeq: 'SEQ-1',
          itemName: '테스트약-1',
          etcOtcName: '전문의약품',
          warnings: [
            {
              type: 'CONCOMITANT_CONTRAINDICATION',
              severity: 'DANGER',
              source: 'DUR',
              target: '201900123',
              message: '스포라녹스캡슐과 병용금기입니다. 의사·약사와 상담하세요.',
              conflictingMedicationId: 205,
              conflictingItemSeq: '201900123',
              conflictingItemName: '스포라녹스캡슐',
            },
          ],
        },
        {
          itemSeq: 'SEQ-2',
          itemName: '테스트약-2',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    renderDurCheckModal({ canEdit: false });

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '테스트' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    const addButtons = await screen.findAllByRole('button', { name: '담기' });
    expect(addButtons).toHaveLength(21);

    // 20건까지 담고 21번째 클릭 시 20건 제한 안내 노출
    for (const btn of addButtons) {
      fireEvent.click(btn);
    }
    expect(
      await screen.findByText('처방전 DUR 사전 점검은 최대 20개 품목까지 담을 수 있습니다.'),
    ).toBeInTheDocument();

    // includeActiveMedications 토글 OFF 후 실행
    const includeActiveCheckbox = screen.getByLabelText(
      '현재 프로필의 활성 복용 약물과도 교차 점검',
    );
    expect(includeActiveCheckbox).toBeChecked();
    fireEvent.click(includeActiveCheckbox);
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    await waitFor(() => {
      expect(durSpy).toHaveBeenCalledWith(12, {
        itemSeqs: expect.arrayContaining(['SEQ-1', 'SEQ-20']),
        includeActiveMedications: false,
      });
    });
    expect(durSpy.mock.calls[0]?.[1].itemSeqs).toHaveLength(20);

    // 상단 consultationNotice, 교차 충돌 구분, 이미지 매핑 확인
    expect(
      await screen.findByText(/금기·주의가 감지된 의약품은 임의로 복용하거나 중단하지 말고/),
    ).toBeInTheDocument();
    expect(screen.getByText('기존 복용 약물과 충돌')).toBeInTheDocument();
    expect(screen.getByText('동시 점검 약물 간 충돌')).toBeInTheDocument();
    expect(screen.getByText('감지된 DUR·프로필 경고 없음')).toBeInTheDocument();

    const mappedImgs = screen.getAllByAltText('테스트약-1');
    expect(mappedImgs.some((el) => el.getAttribute('src') === 'https://example.com/pill-1.png')).toBe(
      true,
    );

    // VIEWER에게는 등록 버튼이 숨겨지고 안내 문구만 표시
    expect(screen.queryByRole('button', { name: '상세 설정 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /일괄 등록/ })).not.toBeInTheDocument();
    expect(screen.getByText(/열람 전용\(VIEWER\) 권한에서는 사전 점검만 가능/)).toBeInTheDocument();
  });

  it('EDITOR 권한은 hasDangerWarning=true일 때 재확인 경고를 거쳐 일괄 등록 또는 상세 설정 등록을 진행한다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '200001234',
          itemName: '리피토정10밀리그램',
          entpName: '한국화이자',
          etcOtcName: '전문의약품',
          mainIngredient: '아토르바스타틴',
          chart: null,
          efcyQesitm: null,
          itemImageUrl: null,
          dataSource: 'PERMIT_INFO',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 1,
      hasDangerWarning: true,
      hasWarning: true,
      consultationNotice:
        '금기·주의가 감지된 의약품은 임의로 복용하거나 중단하지 말고, 처방·복용 전 반드시 담당 의사 또는 약사와 상담하세요.',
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
      ],
    });

    const createSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 301,
      profileId: 12,
      drugInfo: {
        drugCacheId: 101,
        itemSeq: '200001234',
        itemName: '리피토정10밀리그램',
        etcOtcName: '전문의약품',
        itemImageUrl: null,
      },
      displayName: '리피토정10밀리그램',
      groupName: null,
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: null,
      remainingQuantity: null,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    const onBatchRegistered = vi.fn();
    renderDurCheckModal({ canEdit: true, onBatchRegistered });

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '리피토' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    // 일괄 등록 버튼 클릭 -> DANGER 재확인 경고 패널 먼저 표시 (createMedication 아직 미호출)
    fireEvent.click(await screen.findByRole('button', { name: '미등록 1개 약물 일괄 등록' }));
    expect(createSpy).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/금기\(DANGER\) 경고가 포함된 의약품이 있습니다\./),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '위험 인지 후 등록 계속' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(12, {
        itemSeq: '200001234',
        displayName: '리피토정10밀리그램',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
      });
      expect(onBatchRegistered).toHaveBeenCalledWith(1, []);
    });
  });

  it('hasDangerWarning=false일 때는 재확인 없이 상세 설정 등록 플로우로 바로 연결된다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '(주)한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: '흰색 정제',
          efcyQesitm: '해열·진통',
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 0,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice:
        '본 의약품 및 DUR 안전 정보는 참고용입니다. 실제 복용 및 변경·중단 여부는 반드시 담당 의사 또는 약사와 상담하세요.',
      conflicts: [],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    const mockDetail: drugService.DrugDetail = {
      drugCacheId: 101,
      itemSeq: '202106092',
      itemName: '타이레놀정500밀리그람',
      entpName: '(주)한국얀센',
      etcOtcName: '일반의약품',
      mainIngredient: '아세트아미노펜',
      chart: '흰색 정제',
      cancelName: '정상',
      dataSource: 'HYBRID',
      efcyQesitm: '해열·진통',
      useMethodQesitm: '1회 1~2정',
      atpnWarnQesitm: null,
      atpnQesitm: null,
      intrcQesitm: null,
      seQesitm: null,
      depositMethodQesitm: null,
      pnDocText: null,
      itemImageUrl: null,
      durSummary: null,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      warnings: [],
      lastSyncedAt: '2026-11-13T09:00:00+09:00',
    };
    const detailSpy = vi.spyOn(drugService, 'getDrugDetail').mockResolvedValueOnce(mockDetail);
    const onSelectDrugForRegistration = vi.fn();

    renderDurCheckModal({ canEdit: true, onSelectDrugForRegistration });

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    expect(
      await screen.findByText(/본 의약품 및 DUR 안전 정보는 참고용입니다\. 실제 복용/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '상세 설정 등록' }));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith('202106092', 12);
      expect(onSelectDrugForRegistration).toHaveBeenCalledWith(mockDetail);
    });
  });

  it('처방 그룹명 입력 후 일괄 등록 시 모든 생성 요청에 groupName을 함께 전달한다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '(주)한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: '흰색 정제',
          efcyQesitm: '해열·진통',
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 0,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      conflicts: [],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    const createSpy = vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 309,
      profileId: 12,
      drugInfo: null,
      displayName: '타이레놀정500밀리그람',
      groupName: '감기약 처방',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: null,
      remainingQuantity: null,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    const { onOpenChange } = renderDurCheckModal({ canEdit: true });

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    const groupInput = await screen.findByLabelText('처방 그룹명 (선택)');
    fireEvent.change(groupInput, { target: { value: '  감기약 처방  ' } });
    fireEvent.click(screen.getByRole('button', { name: '미등록 1개 약물 일괄 등록' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(12, {
        itemSeq: '202106092',
        displayName: '타이레놀정500밀리그람',
        groupName: '감기약 처방',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
      });
    });

    // 일괄 등록 완료 후 닫힘 시 handleClose(false)를 거쳐 onOpenChange(false)를 호출해야 한다
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('일괄 등록으로 닫힌 뒤 다시 모달을 열어도 이전 처방 그룹명 입력값이 남아 있지 않다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValue({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '(주)한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: '흰색 정제',
          efcyQesitm: '해열·진통',
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValue({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 0,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      conflicts: [],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    vi.spyOn(medicationService, 'createMedication').mockResolvedValueOnce({
      medicationId: 309,
      profileId: 12,
      drugInfo: null,
      displayName: '타이레놀정500밀리그람',
      groupName: '감기약 처방',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: null,
      remainingQuantity: null,
      lowStockWarning: false,
      instructionsMemo: null,
      active: true,
      warnings: [],
    });

    function ControlledWrapper() {
      const [open, setOpen] = useState(true);
      const [queryClient] = useState(
        () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      );
      return (
        <QueryClientProvider client={queryClient}>
          <button type="button" onClick={() => setOpen(true)}>
            모달 다시 열기
          </button>
          <PrescriptionDurCheckModal
            open={open}
            onOpenChange={setOpen}
            profileId={12}
            canEdit
            onSelectDrugForRegistration={vi.fn()}
            onBatchRegistered={vi.fn()}
          />
        </QueryClientProvider>
      );
    }

    render(<ControlledWrapper />);

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    fireEvent.change(await screen.findByLabelText('처방 그룹명 (선택)'), {
      target: { value: '감기약 처방' },
    });
    fireEvent.click(screen.getByRole('button', { name: '미등록 1개 약물 일괄 등록' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '처방 다건 DUR 안전 점검' })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '모달 다시 열기' }));
    expect(await screen.findByText('1. 점검 대상 의약품 선택 (1 / 20)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    expect(((await screen.findByLabelText('처방 그룹명 (선택)')) as HTMLInputElement).value).toBe('');
  });

  it('DUR 안전 점검 실행 중(isPending)에는 중앙 차단형 진행 팝업과 progress가 표시되며 Esc/배경 클릭으로 닫히지 않고 완료 시 결과로 전환된다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: 101,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '(주)한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: '흰색 정제',
          efcyQesitm: '해열·진통',
          itemImageUrl: null,
          dataSource: 'HYBRID',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    let resolveDurCheck!: (value: medicationService.DurCheckResponse) => void;
    vi.spyOn(medicationService, 'checkMedicationsDur').mockImplementationOnce(
      () =>
        new Promise<medicationService.DurCheckResponse>((resolve) => {
          resolveDurCheck = resolve;
        }),
    );

    const { onOpenChange } = renderDurCheckModal({ canEdit: true });

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    const progressDialog = await screen.findByRole('dialog', { name: 'DUR 안전 점검 진행 중' });
    expect(progressDialog).toHaveAttribute('open');
    expect(progressDialog).toHaveAttribute('closedby', 'none');
    expect(
      screen.getByText(
        '선택한 처방 약물 1건의 중복·병용·연령·임부 안전 정보를 확인하고 있습니다. 잠시만 기다려 주세요.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'DUR 안전 점검 진행률' })).toBeInTheDocument();

    const parentDialog = screen.getByRole('dialog', { name: '처방전 DUR 일괄 사전 점검' });
    expect(parentDialog).toHaveAttribute('closedby', 'none');

    const cancelEvent = new Event('cancel', { cancelable: true });
    progressDialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();

    resolveDurCheck({
      profileId: 12,
      checkedCount: 1,
      activeMedicationCount: 0,
      hasDangerWarning: false,
      hasWarning: false,
      consultationNotice: '본 의약품 및 DUR 안전 정보는 참고용입니다.',
      conflicts: [],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    expect(await screen.findByText('2. 일괄 안전 점검 결과')).toBeInTheDocument();
    await waitFor(() => {
      expect(progressDialog).not.toHaveAttribute('open');
      expect(parentDialog).toHaveAttribute('closedby', 'closerequest');
    });
  });

  afterEach(() => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('오프라인 상태에서 DUR 점검 실행 시도 시 비차단 안내 메시지를 노출하고 API를 호출하지 않는다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: null,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          entpName: '한국얀센',
          etcOtcName: '일반의약품',
          mainIngredient: '아세트아미노펜',
          chart: null,
          efcyQesitm: null,
          itemImageUrl: null,
          dataSource: 'PERMIT_INFO',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });
    const durSpy = vi.spyOn(medicationService, 'checkMedicationsDur');

    renderDurCheckModal();

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByRole('button', { name: '담기' }));

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    fireEvent.click(screen.getByRole('button', { name: 'DUR 안전 점검 실행' }));

    expect(
      await screen.findByText(
        '현재 오프라인 상태여서 DUR 안전 점검 작업을 진행할 수 없습니다. 입력 내용은 유지되며, 연결이 복구된 뒤 다시 시도해 주세요.',
      ),
    ).toBeInTheDocument();
    expect(durSpy).not.toHaveBeenCalled();
  });

  it('신규 약물 추가 없이도 현재 등록된 복용 약물만으로 즉시 DUR 일괄 점검을 실행하고 중복 등록 버튼 없이 결과를 표시한다', async () => {
    const durSpy = vi.spyOn(medicationService, 'checkMedicationsDur').mockResolvedValueOnce({
      profileId: 12,
      checkedCount: 2,
      activeMedicationCount: 2,
      hasDangerWarning: false,
      hasWarning: true,
      consultationNotice: '기존 복용 약물 간 효능군 중복이 감지되었습니다.',
      conflicts: [
        {
          type: 'EFFICACY_DUPLICATION',
          severity: 'WARNING',
          sourceItemSeq: '202106092',
          sourceItemName: '타이레놀정500밀리그람',
          targetMedicationId: 102,
          targetItemSeq: '200001111',
          targetItemName: '게보린정',
          existingMedication: true,
          message: '해열진통소염제 효능군 중복 주의',
        },
      ],
      items: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          warnings: [
            {
              type: 'EFFICACY_DUPLICATION',
              severity: 'WARNING',
              source: 'DUR',
              target: 'MEDICATION',
              message: '해열진통소염제 효능군 중복 주의',
              conflictingMedicationId: 102,
              conflictingItemSeq: '200001111',
              conflictingItemName: '게보린정',
            },
          ],
        },
        {
          itemSeq: '200001111',
          itemName: '게보린정',
          etcOtcName: '일반의약품',
          warnings: [],
        },
      ],
    });

    const activeMedications: medicationService.Medication[] = [
      {
        medicationId: 101,
        profileId: 12,
        drugInfo: {
          drugCacheId: 1,
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람',
          etcOtcName: '일반의약품',
          itemImageUrl: 'https://example.com/tylenol.png',
        },
        displayName: '타이레놀',
        groupName: '상비약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 10,
        remainingQuantity: 8,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
      {
        medicationId: 102,
        profileId: 12,
        drugInfo: {
          drugCacheId: 2,
          itemSeq: '200001111',
          itemName: '게보린정',
          etcOtcName: '일반의약품',
          itemImageUrl: null,
        },
        displayName: '게보린',
        groupName: '상비약',
        dosageAmount: 1,
        dosageUnit: 'TABLET',
        totalQuantity: 10,
        remainingQuantity: 5,
        lowStockWarning: false,
        instructionsMemo: null,
        active: true,
        warnings: [],
      },
    ];

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <PrescriptionDurCheckModal
          open
          onOpenChange={vi.fn()}
          profileId={12}
          canEdit
          activeMedications={activeMedications}
          onSelectDrugForRegistration={vi.fn()}
          onBatchRegistered={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const activeOnlyButton = screen.getByRole('button', {
      name: '현재 복용 중인 약물끼리 DUR 점검 (2건)',
    });
    expect(activeOnlyButton).toBeEnabled();
    fireEvent.click(activeOnlyButton);

    await waitFor(() => {
      expect(durSpy).toHaveBeenCalledWith(12, {
        itemSeqs: ['202106092', '200001111'],
        includeActiveMedications: true,
      });
    });

    expect(
      await screen.findByText('현재 복용 중인 약물 2건의 DUR 안전 점검 결과입니다'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('해열진통소염제 효능군 중복 주의').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: '상세 설정 등록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /약물 일괄 등록/ })).not.toBeInTheDocument();
  });
});
