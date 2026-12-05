import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LegalDocumentDialog } from './LegalDocumentDialog';

describe('LegalDocumentDialog 약관·개인정보처리방침 전문 모달', () => {
  it('서비스 이용약관·개인정보처리방침·민감정보 전문을 렌더링하고 동의하기 클릭 시 onAgree와 닫기를 호출한다', () => {
    const onOpenChange = vi.fn();
    const onAgree = vi.fn();

    render(
      <LegalDocumentDialog
        documentId="terms"
        onOpenChange={onOpenChange}
        onAgree={onAgree}
        isAgreed={false}
      />,
    );

    expect(screen.getByRole('heading', { name: '약이음 서비스 이용약관' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '약이음 서비스 이용약관 전문' })).toBeInTheDocument();
    expect(screen.getByText(/제3조 \(의료 행위 비대체 및 면책 고지\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '내용 확인 및 동의하기' }));
    expect(onAgree).toHaveBeenCalledWith('terms');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('onAgree 미전달 시 단순 열람 모드로 닫기 버튼만 노출하고, 이미 동의한 항목은 상태 유지 라벨을 표시한다', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <LegalDocumentDialog documentId="privacy" onOpenChange={onOpenChange} />,
    );

    expect(
      screen.getByRole('heading', { name: '개인정보 수집 및 이용 동의 (개인정보처리방침)' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /동의/ })).not.toBeInTheDocument();

    rerender(
      <LegalDocumentDialog
        documentId="healthData"
        onOpenChange={onOpenChange}
        onAgree={vi.fn()}
        isAgreed
      />,
    );
    expect(
      screen.getByRole('heading', { name: '민감정보(건강·복약 정보) 수집 및 이용 동의' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '동의 상태 유지하고 닫기' })).toBeInTheDocument();
  });
});
