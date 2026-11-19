import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './dialog';

function DialogHarness() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        열기
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="복약 확인"
        description="복용을 완료하시겠습니까?"
      >
        <p>상세 내용</p>
      </Dialog>
    </div>
  );
}

describe('Dialog 컴포넌트', () => {
  beforeEach(() => {
    // jsdom 환경에서 showModal/close 미구현 시 기본 동작 보완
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

  it('열기 버튼 클릭 시 다이얼로그가 열리고 닫기 버튼으로 닫힌다', () => {
    render(<DialogHarness />);

    fireEvent.click(screen.getByRole('button', { name: '열기' }));
    const dialog = screen.getByRole('dialog', { name: '복약 확인' });
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByText('복용을 완료하시겠습니까?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(dialog).not.toHaveAttribute('open');
  });

  it('dismissible={false} 및 hideCloseButton 설정 시 닫기 버튼이 숨겨지고 cancel(Esc)·배경 클릭 닫힘을 차단한다', () => {
    const onOpenChange = vi.fn();

    render(
      <Dialog
        open
        onOpenChange={onOpenChange}
        title="진행 중 안내"
        description="잠시만 기다려 주세요."
        dismissible={false}
        hideCloseButton
      >
        <p>차단 콘텐츠</p>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: '진행 중 안내' });
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('closedby', 'none');
    expect(screen.queryByRole('button', { name: '닫기' })).not.toBeInTheDocument();

    const cancelEvent = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(dialog).toHaveAttribute('open');

    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 300,
      top: 100,
      bottom: 200,
      width: 200,
      height: 100,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(dialog, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(dialog, { clientX: 10, clientY: 10 });

    expect(dialog).toHaveAttribute('open');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('높이 제약·스크롤 클래스와 안전 액션 data-autofocus 초기 포커스를 적용한다', () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="삭제 확인" description="계속하시겠습니까?">
        <div className="flex justify-end gap-2">
          <button type="button" data-autofocus="true">
            취소
          </button>
          <button type="button">삭제</button>
        </div>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: '삭제 확인' });
    expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '취소' }));
  });
});
