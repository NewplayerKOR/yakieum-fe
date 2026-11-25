import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopyButton } from './CopyButton';

describe('CopyButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('복사 실패 시 버튼을 비활성화하지 않고 data-failed, 실패 레이블 및 라이브 알림을 표시한다', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard denied')),
      },
    });
    document.execCommand = vi.fn().mockReturnValue(false);

    render(<CopyButton text="YI-1234-5678" label="코드 복사" />);

    const button = screen.getByRole('button', { name: '코드 복사' });
    fireEvent.click(button);

    await waitFor(() => {
      const failedButton = screen.getByRole('button', { name: '복사 실패' });
      expect(failedButton).toHaveAttribute('data-failed', 'true');
      expect(failedButton).not.toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent('클립보드 복사에 실패했습니다.');
    });
  });

  it('비동기 복사 완료 전 컴포넌트가 언마운트되면 타이머를 예약하거나 상태를 갱신하지 않는다', async () => {
    vi.useFakeTimers();
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');

    let resolveWrite: () => void = () => {};
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(
          () =>
            new Promise<void>((resolve) => {
              resolveWrite = resolve;
            }),
        ),
      },
    });

    const { unmount } = render(<CopyButton text="YI-9999-0000" />);

    fireEvent.click(screen.getByRole('button', { name: '복사' }));
    const timersBeforeUnmount = setTimeoutSpy.mock.calls.length;

    unmount();

    await act(async () => {
      resolveWrite();
      await Promise.resolve();
    });

    expect(setTimeoutSpy.mock.calls.length).toBe(timersBeforeUnmount);
  });
});
