import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyAppUpdate,
  checkForAppUpdate,
  getCurrentAppBuildId,
  initPwaUpdateMonitor,
  registerServiceWorker,
  resetPwaUpdateStateForTest,
  usePwaInstall,
  usePwaUpdate,
} from '@/lib/pwa';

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

function PwaUpdateProbe() {
  const { currentBuildId, latestBuildId, updateAvailable, dismissed, dismissUpdateBanner } =
    usePwaUpdate();

  return (
    <div>
      <div data-testid="current-build-id">{currentBuildId}</div>
      <div data-testid="latest-build-id">{latestBuildId ?? 'none'}</div>
      <div data-testid="update-available">{String(updateAvailable)}</div>
      <div data-testid="update-dismissed">{String(dismissed)}</div>
      <button type="button" onClick={dismissUpdateBanner}>
        닫기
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

describe('PWA 무재설치 자동 업데이트 감지·적용 및 비상 캐시 새로고침', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    resetPwaUpdateStateForTest();
  });

  afterEach(() => {
    resetPwaUpdateStateForTest();
  });

  it('registerServiceWorker는 updateViaCache: none으로 등록하고 controllerchange 발생 시 업데이트 가능 상태를 반영한다', async () => {
    const swListeners = new Map<string, EventListener>();
    const registerMock = vi.fn().mockResolvedValue({
      waiting: null,
      installing: null,
      addEventListener: vi.fn(),
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: { state: 'activated' },
        register: registerMock,
        getRegistration: vi.fn().mockResolvedValue(null),
        addEventListener: vi.fn((type: string, listener: EventListener) => {
          swListeners.set(type, listener);
        }),
      },
    });

    render(<PwaUpdateProbe />);
    expect(screen.getByTestId('update-available')).toHaveTextContent('false');

    await act(async () => {
      await registerServiceWorker();
    });

    expect(registerMock).toHaveBeenCalledWith('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });

    act(() => {
      swListeners.get('controllerchange')?.(new Event('controllerchange'));
    });

    expect(screen.getByTestId('update-available')).toHaveTextContent('true');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.getByTestId('update-dismissed')).toHaveTextContent('true');
  });

  it('checkForAppUpdate는 오프라인을 건너뛰고 /version.json buildId 불일치를 감지한다', async () => {
    const currentId = getCurrentAppBuildId();
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // 1. 오프라인 -> 네트워크 요청 없이 offline 반환
    const offlineResult = await checkForAppUpdate({ force: true });
    expect(offlineResult.status).toBe('offline');
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. 온라인 + 동일 buildId -> up-to-date
    onLineSpy.mockReturnValue(true);
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ buildId: currentId }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const sameResult = await checkForAppUpdate({ force: true });
    expect(sameResult.status).toBe('up-to-date');
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/^\/version\.json\?t=\d+$/),
      expect.objectContaining({ cache: 'no-store' }),
    );

    // 3. 온라인 + 새 buildId -> update-available 및 스토어 갱신
    render(<PwaUpdateProbe />);
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ buildId: 'next-release-20261127' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await act(async () => {
      const nextResult = await checkForAppUpdate({ force: true });
      expect(nextResult.status).toBe('update-available');
      expect(nextResult.latestBuildId).toBe('next-release-20261127');
    });

    expect(screen.getByTestId('update-available')).toHaveTextContent('true');
    expect(screen.getByTestId('latest-build-id')).toHaveTextContent('next-release-20261127');
  });

  it('applyAppUpdate(clearCaches=true)는 yakieum/phill-log 캐시만 정리하고 localStorage를 보존한 채 대기 SW 활성화 및 리로드를 수행한다', async () => {
    localStorage.setItem('yakieum-theme', 'dark');
    const deletedCaches: string[] = [];
    Object.defineProperty(globalThis, 'caches', {
      configurable: true,
      value: {
        keys: vi
          .fn()
          .mockResolvedValue([
            'yakieum-app-shell-v3',
            'phill-log-app-shell-v1',
            'other-origin-cache',
          ]),
        delete: vi.fn(async (key: string) => {
          deletedCaches.push(key);
          return true;
        }),
      },
    });

    const waitingPostMessage = vi.fn();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          waiting: { postMessage: waitingPostMessage },
        }),
      },
    });

    const reloadMock = vi.fn();
    await applyAppUpdate({ clearCaches: true, reload: reloadMock });

    expect(deletedCaches).toEqual(['yakieum-app-shell-v3', 'phill-log-app-shell-v1']);
    expect(localStorage.getItem('yakieum-theme')).toBe('dark');
    expect(waitingPostMessage).toHaveBeenCalledWith({ type: 'YAKIEUM_SKIP_WAITING' });
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it('initPwaUpdateMonitor는 vite:preloadError 발생 시 1회만 안전 리로드하고 60초 내 무한 리로드를 차단한다', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: null,
        register: vi.fn().mockResolvedValue(null),
        getRegistration: vi.fn().mockResolvedValue(null),
        addEventListener: vi.fn(),
      },
    });

    const reloadMock = vi.fn();
    const cleanup = initPwaUpdateMonitor({ reload: reloadMock });

    const firstEvent = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(firstEvent);
    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalledTimes(1);
    });
    expect(firstEvent.defaultPrevented).toBe(true);

    // 60초 내 재발 시 무한 리로드 방지
    const secondEvent = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(secondEvent);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reloadMock).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
