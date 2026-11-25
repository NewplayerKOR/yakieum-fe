import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePwaInstall } from '@/lib/pwa';

function PwaInstallProbe() {
  const { canInstall, isInstalled, statusMessage, triggerInstall } = usePwaInstall();

  return (
    <div>
      <div data-testid="can-install">{String(canInstall)}</div>
      <div data-testid="is-installed">{String(isInstalled)}</div>
      <div data-testid="status-message">{statusMessage ?? ''}</div>
      <button type="button" onClick={() => void triggerInstall()}>
        앱 설치
      </button>
    </div>
  );
}

describe('usePwaInstall (약이음 PWA 설치 안내 문구)', () => {
  it('appinstalled 이벤트 발생 시 약이음 설치 완료 문구를 표시한다', () => {
    render(<PwaInstallProbe />);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(screen.getByTestId('is-installed')).toHaveTextContent('true');
    expect(screen.getByTestId('status-message')).toHaveTextContent(
      '약이음 앱이 기기에 설치되었습니다.',
    );
  });

  it('beforeinstallprompt 수락 시 약이음 앱 설치 완료 문구를 표시한다', async () => {
    render(<PwaInstallProbe />);

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    installEvent.prompt = promptMock;
    installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(screen.getByTestId('can-install')).toHaveTextContent('true');
    fireEvent.click(screen.getByRole('button', { name: '앱 설치' }));

    await waitFor(() => {
      expect(screen.getByTestId('status-message')).toHaveTextContent(
        '약이음 앱 설치를 완료했습니다.',
      );
    });
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('is-installed')).toHaveTextContent('true');
  });
});
