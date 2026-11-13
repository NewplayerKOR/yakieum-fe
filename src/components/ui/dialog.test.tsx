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
});
