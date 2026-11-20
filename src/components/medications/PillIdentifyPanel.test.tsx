import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DrugSearchModal } from '@/components/medications/DrugSearchModal';
import * as drugService from '@/services/drug.service';

describe('DrugSearchModal 낱알 식별 탭 및 상세·DUR 연동', () => {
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

  it('모양·색상·각인 탭으로 전환하고 최소 1조건 검증 후 낱알 식별 결과를 상세·DUR 조회와 약물 등록으로 연결한다', async () => {
    const identifySpy = vi.spyOn(drugService, 'identifyPills').mockResolvedValue({
      content: [
        {
          itemSeq: '202106092',
          itemName: '타이레놀정500밀리그람(아세트아미노펜)',
          entpName: '한국존슨앤드존슨판매(유)',
          drugShape: '장방형',
          colorClass1: '하양',
          colorClass2: null,
          printFront: 'TYLENOL',
          printBack: '500',
          chart: '흰색의 장방형 필름코팅정제',
          className: '해열.진통.소염제',
          itemImageUrl: null,
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      hasNext: false,
    });

    const detailSpy = vi.spyOn(drugService, 'getDrugDetail').mockResolvedValue({
      drugCacheId: 10,
      itemSeq: '202106092',
      itemName: '타이레놀정500밀리그람(아세트아미노펜)',
      entpName: '한국존슨앤드존슨판매(유)',
      etcOtcName: '일반의약품',
      mainIngredient: '아세트아미노펜',
      chart: '흰색의 장방형 필름코팅정제',
      cancelName: null,
      dataSource: 'HYBRID',
      efcyQesitm: '감기로 인한 발열 및 동통',
      useMethodQesitm: '성인 1회 1~2정',
      atpnWarnQesitm: null,
      atpnQesitm: null,
      intrcQesitm: null,
      seQesitm: null,
      depositMethodQesitm: null,
      pnDocText: null,
      itemImageUrl: null,
      durSummary: null,
      consultationNotice: '복용 전 의사 또는 약사와 상담하세요.',
      warnings: [],
      lastSyncedAt: '2026-11-19T12:00:00+09:00',
    });

    const onSelectDrug = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <DrugSearchModal open onOpenChange={vi.fn()} profileId={12} onSelectDrug={onSelectDrug} />
      </QueryClientProvider>,
    );

    const identifyTab = screen.getByRole('tab', { name: '모양·색상·각인으로 찾기' });
    fireEvent.click(identifyTab);
    expect(identifyTab).toHaveAttribute('aria-selected', 'true');

    // 조건 없이 검색 시 최소 1조건 검증
    fireEvent.click(screen.getByRole('button', { name: '낱알 식별 검색' }));
    expect(
      await screen.findByText('모양, 색상, 앞면 각인, 뒷면 각인 중 최소 1개 이상 입력해 주세요.'),
    ).toBeInTheDocument();
    expect(identifySpy).not.toHaveBeenCalled();

    // 모양 + 각인 입력 후 검색
    fireEvent.click(screen.getByRole('button', { name: '장방형' }));
    fireEvent.change(screen.getByLabelText('앞면 각인 문자 (선택)'), {
      target: { value: 'TYLENOL' },
    });
    fireEvent.click(screen.getByRole('button', { name: '낱알 식별 검색' }));

    await waitFor(() => {
      expect(identifySpy).toHaveBeenCalledWith(
        expect.objectContaining({ shape: '장방형', printFront: 'TYLENOL' }),
      );
    });

    fireEvent.click(await screen.findByText('타이레놀정500밀리그람(아세트아미노펜)'));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith('202106092', 12);
    });

    fireEvent.click(await screen.findByRole('button', { name: '이 약물로 등록하기' }));
    expect(onSelectDrug).toHaveBeenCalledWith(expect.objectContaining({ itemSeq: '202106092' }));
  });
});
