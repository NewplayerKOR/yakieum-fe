import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithInstall extends Navigator {
  install?: () => Promise<void>;
}

/**
 * PWA Service Worker(/sw.js)를 브라우저 지원 환경에서만 등록한다.
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const byMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(byMedia || nav.standalone);
}

/**
 * Web Install API(navigator.install) 및 beforeinstallprompt 기반 점진적 PWA 설치 훅.
 * 설치 메커니즘을 지원하지 않는 브라우저에서는 설치 버튼을 노출하지 않는다.
 */
export function usePwaInstall() {
  const supportsWebInstall =
    typeof Navigator !== 'undefined' &&
    typeof (Navigator.prototype as NavigatorWithInstall).install === 'function';

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(isStandaloneMode);
  const [isInstalling, setIsInstalling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setStatusMessage('필로그 앱이 기기에 설치되었습니다.');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const canInstall = !isInstalled && (supportsWebInstall || deferredPrompt !== null);

  const triggerInstall = useCallback(async () => {
    if (isInstalling || !canInstall) {
      return;
    }

    setIsInstalling(true);
    setStatusMessage(null);

    try {
      const nav = navigator as NavigatorWithInstall;
      if (supportsWebInstall && typeof nav.install === 'function') {
        await nav.install();
        setIsInstalled(true);
        setStatusMessage('앱 설치 또는 실행이 완료되었습니다.');
        return;
      }

      if (deferredPrompt) {
        const promptEvent = deferredPrompt;
        setDeferredPrompt(null);
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
          setIsInstalled(true);
          setStatusMessage('필로그 앱 설치를 완료했습니다.');
        } else {
          setStatusMessage('앱 설치가 취소되었습니다.');
        }
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('앱 설치가 취소되었습니다.');
      } else {
        setStatusMessage('앱 설치를 시작하지 못했습니다. 브라우저 메뉴의 설치 기능을 이용해 주세요.');
      }
    } finally {
      setIsInstalling(false);
    }
  }, [canInstall, deferredPrompt, isInstalling, supportsWebInstall]);

  return {
    canInstall,
    isInstalled,
    isInstalling,
    statusMessage,
    triggerInstall,
  };
}
