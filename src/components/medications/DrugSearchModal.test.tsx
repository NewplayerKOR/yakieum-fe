import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DrugSearchModal } from '@/components/medications/DrugSearchModal';
import * as drugService from '@/services/drug.service';
import { ApiError, TransientErrorCode } from '@/types/error-codes';

function renderDrugSearchModal(profileId = 12) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onOpenChange = vi.fn();
  const onSelectDrug = vi.fn();

  render(
    <QueryClientProvider client={queryClient}>
      <DrugSearchModal
        open
        onOpenChange={onOpenChange}
        profileId={profileId}
        onSelectDrug={onSelectDrug}
      />
    </QueryClientProvider>,
  );

  return { onOpenChange, onSelectDrug };
}

describe('DrugSearchModal 통합 검색 필터·페이지네이션·PERMIT_INFO/DUR 상세', () => {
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

  afterEach(() => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('etcOtc 필터(ETC/OTC)·includeCanceled 토글·페이지네이션 및 nullable PERMIT_INFO 항목을 안전하게 처리한다', async () => {
    const searchSpy = vi
      .spyOn(drugService, 'searchDrugs')
      .mockResolvedValueOnce({
        content: [
          {
            drugCacheId: null,
            itemSeq: '200001234',
            itemName: '리피토정10밀리그램',
            entpName: '한국화이자제약(주)',
            etcOtcName: '전문의약품',
            mainIngredient: '아토르바스타틴칼슘삼수화물',
            chart: null,
            efcyQesitm: null,
            itemImageUrl: null,
            dataSource: 'PERMIT_INFO',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 15,
        totalPages: 2,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        content: [
          {
            drugCacheId: 102,
            itemSeq: '200001235',
            itemName: '리피토정20밀리그램',
            entpName: '한국화이자제약(주)',
            etcOtcName: '전문의약품',
            mainIngredient: '아토르바스타틴칼슘삼수화물',
            chart: '흰색 타원형 정제',
            efcyQesitm: '고지혈증 치료',
            itemImageUrl: null,
            dataSource: 'HYBRID',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 12,
        totalPages: 2,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        content: [
          {
            drugCacheId: 103,
            itemSeq: '200009999',
            itemName: '리피토취하품목',
            entpName: '한국화이자제약(주)',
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
        totalElements: 13,
        totalPages: 2,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        content: [
          {
            drugCacheId: 104,
            itemSeq: '200008888',
            itemName: '리피토2페이지품목',
            entpName: null,
            etcOtcName: '전문의약품',
            mainIngredient: null,
            chart: null,
            efcyQesitm: null,
            itemImageUrl: null,
            dataSource: 'PERMIT_INFO',
          },
        ],
        page: 1,
        size: 10,
        totalElements: 13,
        totalPages: 2,
        hasNext: false,
      });

    renderDrugSearchModal();

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '리피토' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    expect(await screen.findByText('리피토정10밀리그램')).toBeInTheDocument();
    expect(screen.getByText('허가정보')).toBeInTheDocument();
    expect(
      screen.getByText('상세 조회 시 효능·용법 및 DUR 정보를 불러옵니다.'),
    ).toBeInTheDocument();
    expect(searchSpy).toHaveBeenNthCalledWith(1, '리피토', 0, 10, {
      etcOtc: 'ALL',
      includeCanceled: false,
    });

    // 전문의약품 필터 전환
    fireEvent.click(screen.getByLabelText('전문의약품'));
    await waitFor(() => {
      expect(searchSpy).toHaveBeenNthCalledWith(2, '리피토', 0, 10, {
        etcOtc: 'ETC',
        includeCanceled: false,
      });
    });
    expect(await screen.findByText('리피토정20밀리그램')).toBeInTheDocument();
    expect(screen.getByText('성상: 흰색 타원형 정제')).toBeInTheDocument();

    // 취소·취하 품목 포함 토글
    fireEvent.click(screen.getByLabelText('취소·취하 품목 포함'));
    await waitFor(() => {
      expect(searchSpy).toHaveBeenNthCalledWith(3, '리피토', 0, 10, {
        etcOtc: 'ETC',
        includeCanceled: true,
      });
    });

    // 다음 페이지 이동
    fireEvent.click(await screen.findByRole('button', { name: '다음' }));
    await waitFor(() => {
      expect(searchSpy).toHaveBeenNthCalledWith(4, '리피토', 1, 10, {
        etcOtc: 'ETC',
        includeCanceled: true,
      });
    });
    expect(await screen.findByText('리피토2페이지품목')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
  });

  it('상세 조회 시 @JsonInclude(NON_NULL)로 일부 키가 생략된 durSummary·pnDocText·consultationNotice를 안전하게 렌더링한다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: null,
          itemSeq: '200001234',
          itemName: '리피토정10밀리그램',
          entpName: '한국화이자제약(주)',
          etcOtcName: '전문의약품',
          mainIngredient: '아토르바스타틴칼슘삼수화물',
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

    // @JsonInclude(NON_NULL)에 의해 efficacyGroupName / elderlyCautionContent 키 자체가 생략된 형태 모킹
    vi.spyOn(drugService, 'getDrugDetail').mockResolvedValueOnce({
      drugCacheId: 102,
      itemSeq: '200001234',
      itemName: '리피토정10밀리그램',
      entpName: '한국화이자제약(주)',
      etcOtcName: '전문의약품',
      mainIngredient: '아토르바스타틴칼슘삼수화물',
      chart: '흰색의 타원형 필름코팅정제',
      cancelName: '취하',
      dataSource: 'PERMIT_INFO',
      efcyQesitm: '심장혈관 질환 위험성 감소',
      useMethodQesitm: '1일 1회 10mg',
      atpnWarnQesitm: null,
      atpnQesitm: null,
      intrcQesitm: null,
      seQesitm: null,
      depositMethodQesitm: '실온 보관',
      pnDocText: '임의 중단 없이 매일 같은 시간 복용',
      itemImageUrl: null,
      durSummary: {
        hasAgeTaboo: false,
        hasElderlyCaution: true,
        hasPregnancyTaboo: true,
        hasDosageCaution: false,
        hasDurationCaution: false,
        hasSplitCaution: false,
        pregnancyTabooContent: '1등급: 태아 기형 유발 가능성으로 투여 금기',
      },
      consultationNotice: '금기·주의가 감지된 의약품은 반드시 담당 의사 또는 약사와 상담하세요.',
      warnings: [
        {
          type: 'PREGNANCY_CONTRAINDICATION',
          severity: 'DANGER',
          source: 'DUR',
          target: 'PREGNANCY',
          message: '임부금기 의약품입니다. 복용 전 의사 또는 약사와 상담하세요.',
          conflictingMedicationId: null,
          conflictingItemSeq: null,
          conflictingItemName: null,
        },
      ],
      lastSyncedAt: '2026-11-13T21:30:00+09:00',
    });

    renderDrugSearchModal();

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '리피토' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByText('리피토정10밀리그램'));

    expect(await screen.findByText('식약처 DUR 안전 요약')).toBeInTheDocument();
    expect(screen.getByText('허가상태: 취하')).toBeInTheDocument();
    expect(screen.getByText('노인주의')).toBeInTheDocument();
    expect(screen.getAllByText('임부금기').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('1등급: 태아 기형 유발 가능성으로 투여 금기')).toBeInTheDocument();
    expect(screen.getByText('임의 중단 없이 매일 같은 시간 복용')).toBeInTheDocument();
    expect(
      screen.getByText('금기·주의가 감지된 의약품은 반드시 담당 의사 또는 약사와 상담하세요.'),
    ).toBeInTheDocument();
  });

  it('Tier 3 상세 지연 로드 실패 시 [다시 시도]로 재조회하고 상세 본문·durSummary null 응답을 안전하게 렌더링한다', async () => {
    vi.spyOn(drugService, 'searchDrugs').mockResolvedValueOnce({
      content: [
        {
          drugCacheId: null,
          itemSeq: '200009001',
          itemName: '신규경량약물정',
          entpName: null,
          etcOtcName: '전문의약품',
          mainIngredient: null,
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

    const detailSpy = vi
      .spyOn(drugService, 'getDrugDetail')
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          code: TransientErrorCode.HTTP_503,
          message: '서버가 일시적으로 혼잡합니다.',
        }),
      )
      .mockResolvedValueOnce({
        drugCacheId: 201,
        itemSeq: '200009001',
        itemName: '신규경량약물정',
        entpName: null,
        etcOtcName: '전문의약품',
        mainIngredient: null,
        chart: null,
        cancelName: '정상',
        dataSource: 'PERMIT_INFO',
        efcyQesitm: null,
        useMethodQesitm: null,
        atpnWarnQesitm: null,
        atpnQesitm: null,
        intrcQesitm: null,
        seQesitm: null,
        depositMethodQesitm: null,
        pnDocText: null,
        itemImageUrl: null,
        durSummary: null,
        consultationNotice: null,
        warnings: [],
        lastSyncedAt: null,
      });

    renderDrugSearchModal();

    fireEvent.change(screen.getByLabelText('의약품 검색어'), { target: { value: '신규' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(await screen.findByText('신규경량약물정'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      '의약품 상세 조회 작업은 오프라인 임시 저장을 지원하지 않으므로 연결 복구 후 다시 시도해 주세요.',
    );

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText('식약처에서 제공된 상세 효능·용법·주의사항 본문이 아직 등록되어 있지 않습니다.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('식약처 DUR 요약 정보가 등록되어 있지 않거나 해당 사항이 없습니다.'),
    ).toBeInTheDocument();
  });

  it('오프라인 상태에서 의약품 검색 시도 시 비차단 안내 메시지를 노출하고 검색 입력값을 유지한다', async () => {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    const searchSpy = vi.spyOn(drugService, 'searchDrugs');

    renderDrugSearchModal();

    expect(
      screen.getByText(
        /오프라인 또는 서버 연결 대기 상태입니다\. 의약품 온라인 검색 작업은 연결이 복구된 뒤 다시 시도해 주세요\./,
      ),
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText('의약품 검색어');
    fireEvent.change(searchInput, { target: { value: '타이레놀' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    expect(
      await screen.findByText(
        '현재 오프라인 상태여서 의약품 검색 작업을 진행할 수 없습니다. 입력 내용은 유지되며, 연결이 복구된 뒤 다시 시도해 주세요.',
      ),
    ).toBeInTheDocument();
    expect(searchInput).toHaveValue('타이레놀');
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('시맨틱 <search> 랜드마크와 검색 검증 실패 시 role="alert"·aria-describedby·포커스 이동을 제공한다', async () => {
    renderDrugSearchModal();

    const searchRegion = document.querySelector('search[aria-label="의약품 통합 검색"]');
    expect(searchRegion).not.toBeNull();
    const formEl = searchRegion?.querySelector('form');
    expect(formEl).toHaveAttribute('novalidate');

    const searchInput = screen.getByLabelText('의약품 검색어') as HTMLInputElement;
    expect(searchInput).toHaveAttribute('type', 'search');
    expect(searchInput).toHaveAttribute('enterkeyhint', 'search');

    fireEvent.change(searchInput, { target: { value: '타' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    const alertEl = await screen.findByRole('alert');
    expect(alertEl).toHaveTextContent('검색어는 2자 이상 입력해 주세요.');
    expect(searchInput).toHaveAttribute('aria-invalid', 'true');
    expect(searchInput).toHaveAttribute('aria-describedby', alertEl.id);
    expect(document.activeElement).toBe(searchInput);
  });
});
