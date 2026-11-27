import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithInstall extends Navigator {
  install?: () => Promise<void>;
}

export interface PwaUpdateState {
  currentBuildId: string;
  latestBuildId: string | null;
  updateAvailable: boolean;
  dismissed: boolean;
  isChecking: boolean;
  isApplying: boolean;
}

export type AppUpdateCheckStatus = 'up-to-date' | 'update-available' | 'offline' | 'error';

export interface AppUpdateCheckResult {
  status: AppUpdateCheckStatus;
  currentBuildId: string;
  latestBuildId: string | null;
}

const APP_UPDATE_CHECK_COOLDOWN_MS = 5 * 60 * 1000;
const APP_UPDATE_INTERVAL_MS = 30 * 60 * 1000;
const INITIAL_UPDATE_CHECK_DELAY_MS = 3_000;
const PRELOAD_RELOAD_GUARD_KEY = 'yakieum-preload-reload-at';
const PRELOAD_RELOAD_GUARD_MS = 60 * 1000;
const APP_SHELL_CACHE_PREFIX = 'yakieum-';
const LEGACY_APP_SHELL_CACHE_PREFIX = 'phill-log-';

/** 현재 번들에 주입된 빌드 식별자를 반환한다 */
export function getCurrentAppBuildId(): string {
  return typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.trim()
    ? __APP_BUILD_ID__.trim()
    : 'dev';
}

const updateListeners = new Set<() => void>();
const observedRegistrations = new WeakSet<ServiceWorkerRegistration>();
let controllerChangeAttached = false;
let hadControllerAtRegister = false;
let lastUpdateCheckAt = 0;
let activeCheckPromise: Promise<AppUpdateCheckResult> | null = null;
let monitorCleanup: (() => void) | null = null;

let pwaUpdateState: PwaUpdateState = {
  currentBuildId: getCurrentAppBuildId(),
  latestBuildId: null,
  updateAvailable: false,
  dismissed: false,
  isChecking: false,
  isApplying: false,
};

function emitPwaUpdateState(patch: Partial<PwaUpdateState>) {
  pwaUpdateState = { ...pwaUpdateState, ...patch };
  for (const listener of updateListeners) {
    listener();
  }
}

function subscribePwaUpdate(listener: () => void): () => void {
  updateListeners.add(listener);
  return () => {
    updateListeners.delete(listener);
  };
}

function getPwaUpdateSnapshot(): PwaUpdateState {
  return pwaUpdateState;
}

function markUpdateAvailable(latestBuildId?: string | null) {
  emitPwaUpdateState({
    updateAvailable: true,
    dismissed: false,
    latestBuildId: latestBuildId ?? pwaUpdateState.latestBuildId,
  });
}

function attachRegistrationUpdateListeners(registration: ServiceWorkerRegistration) {
  if (observedRegistrations.has(registration)) {
    return;
  }
  observedRegistrations.add(registration);

  const hasActiveController = () =>
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller);

  if (registration.waiting && hasActiveController()) {
    markUpdateAvailable();
  }

  if (typeof registration.addEventListener === 'function') {
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing || typeof installing.addEventListener !== 'function') {
        return;
      }
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && hasActiveController()) {
          markUpdateAvailable();
        }
      });
    });
  }
}

function attachControllerChangeListener() {
  if (
    controllerChangeAttached ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    typeof navigator.serviceWorker.addEventListener !== 'function'
  ) {
    return;
  }

  controllerChangeAttached = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtRegister) {
      hadControllerAtRegister = true;
      return;
    }
    if (!pwaUpdateState.isApplying) {
      markUpdateAvailable();
    }
  });
}

/**
 * PWA Service Worker(/sw.js)를 브라우저 HTTP 캐시를 우회(`updateViaCache: 'none'`)하여 등록한다.
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  hadControllerAtRegister = hadControllerAtRegister || Boolean(navigator.serviceWorker.controller);
  attachControllerChangeListener();

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });
    if (registration) {
      attachRegistrationUpdateListeners(registration);
    }
    return registration;
  } catch {
    return null;
  }
}

/**
 * 서버의 `/version.json` 및 활성 Service Worker 업데이트를 확인한다.
 * 오프라인에서는 네트워크 요청을 생략하며, 일반 자동 점검은 5분 스로틀을 적용한다.
 */
export async function checkForAppUpdate(options?: {
  force?: boolean;
}): Promise<AppUpdateCheckResult> {
  const currentBuildId = getCurrentAppBuildId();
  if (pwaUpdateState.currentBuildId !== currentBuildId) {
    emitPwaUpdateState({ currentBuildId });
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      currentBuildId,
      latestBuildId: pwaUpdateState.latestBuildId,
    };
  }

  const now = Date.now();
  if (!options?.force && lastUpdateCheckAt > 0 && now - lastUpdateCheckAt < APP_UPDATE_CHECK_COOLDOWN_MS) {
    return {
      status: pwaUpdateState.updateAvailable ? 'update-available' : 'up-to-date',
      currentBuildId,
      latestBuildId: pwaUpdateState.latestBuildId,
    };
  }

  if (activeCheckPromise) {
    return activeCheckPromise;
  }

  lastUpdateCheckAt = now;
  emitPwaUpdateState({ isChecking: true });

  const task = (async (): Promise<AppUpdateCheckResult> => {
    let hasWaitingSw = false;
    let swUpdateErrored = false;

    const swTask = (async () => {
      if (
        typeof navigator === 'undefined' ||
        !('serviceWorker' in navigator) ||
        typeof navigator.serviceWorker?.getRegistration !== 'function'
      ) {
        return;
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        if (!registration) {
          return;
        }
        attachRegistrationUpdateListeners(registration);
        if (typeof registration.update === 'function') {
          await registration.update();
        }
        if (registration.waiting && Boolean(navigator.serviceWorker.controller)) {
          hasWaitingSw = true;
        }
      } catch {
        swUpdateErrored = true;
      }
    })();

    let versionFetchOk = false;
    let serverBuildId: string | null = null;

    const versionTask = (async () => {
      if (typeof fetch !== 'function') {
        return;
      }
      try {
        const response = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          return;
        }
        const parsed: unknown = await response.json();
        if (
          parsed &&
          typeof parsed === 'object' &&
          typeof (parsed as { buildId?: unknown }).buildId === 'string'
        ) {
          const candidate = (parsed as { buildId: string }).buildId.trim();
          if (candidate) {
            serverBuildId = candidate;
            versionFetchOk = true;
          }
        }
      } catch {
        versionFetchOk = false;
      }
    })();

    await Promise.all([swTask, versionTask]);

    const hasNewBuild = Boolean(serverBuildId && serverBuildId !== currentBuildId);
    if (hasWaitingSw || hasNewBuild) {
      emitPwaUpdateState({
        updateAvailable: true,
        dismissed: false,
        latestBuildId: serverBuildId ?? pwaUpdateState.latestBuildId,
        isChecking: false,
      });
      return {
        status: 'update-available',
        currentBuildId,
        latestBuildId: serverBuildId ?? pwaUpdateState.latestBuildId,
      };
    }

    if (!versionFetchOk && swUpdateErrored) {
      emitPwaUpdateState({ isChecking: false });
      return {
        status: 'error',
        currentBuildId,
        latestBuildId: pwaUpdateState.latestBuildId,
      };
    }

    if (!versionFetchOk) {
      emitPwaUpdateState({ isChecking: false });
      return {
        status: pwaUpdateState.updateAvailable ? 'update-available' : 'error',
        currentBuildId,
        latestBuildId: pwaUpdateState.latestBuildId,
      };
    }

    emitPwaUpdateState({
      latestBuildId: serverBuildId ?? currentBuildId,
      isChecking: false,
    });
    return {
      status: pwaUpdateState.updateAvailable ? 'update-available' : 'up-to-date',
      currentBuildId,
      latestBuildId: serverBuildId ?? currentBuildId,
    };
  })();

  activeCheckPromise = task;
  try {
    return await task;
  } finally {
    activeCheckPromise = null;
  }
}

/**
 * 대기 중인 Service Worker를 활성화(필요 시 App Shell 캐시 정리)하고 페이지를 새로고침해 최신 버전을 적용한다.
 * 로그인 정보와 오프라인 복약 큐(`localStorage`)는 보존한다.
 */
export async function applyAppUpdate(options?: {
  clearCaches?: boolean;
  reload?: () => void;
}): Promise<void> {
  if (pwaUpdateState.isApplying) {
    return;
  }

  emitPwaUpdateState({ isApplying: true });

  try {
    if (options?.clearCaches && typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const cacheKeys = await caches.keys().catch(() => [] as string[]);
      await Promise.all(
        cacheKeys.map((key) => {
          const isYakieumCache =
            key.startsWith(APP_SHELL_CACHE_PREFIX) ||
            key.startsWith(LEGACY_APP_SHELL_CACHE_PREFIX);
          return isYakieumCache ? caches.delete(key).catch(() => false) : Promise.resolve(false);
        }),
      );
    }

    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      typeof navigator.serviceWorker?.getRegistration === 'function'
    ) {
      const registration = await navigator.serviceWorker
        .getRegistration('/sw.js')
        .catch(() => undefined);
      if (registration?.waiting && typeof registration.waiting.postMessage === 'function') {
        registration.waiting.postMessage({ type: 'YAKIEUM_SKIP_WAITING' });
      } else if (registration && typeof registration.update === 'function') {
        await registration.update().catch(() => undefined);
      }
    }

    const doReload =
      options?.reload ??
      (() => {
        if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
          window.location.reload();
        }
      });
    doReload();
  } finally {
    emitPwaUpdateState({ isApplying: false });
  }
}

export function dismissPwaUpdateBanner() {
  emitPwaUpdateState({ dismissed: true });
}

/**
 * 앱 기동 시 Service Worker 등록, 포그라운드 복귀·온라인 복구 업데이트 점검,
 * 및 배포 직후 동적 청크 로드 실패(`vite:preloadError`) 1회 안전 복구를 초기화한다.
 */
export function initPwaUpdateMonitor(options?: { reload?: () => void }): () => void {
  if (monitorCleanup) {
    return monitorCleanup;
  }

  void registerServiceWorker();

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  };

  const handleOnline = () => {
    void checkForAppUpdate();
  };

  const handlePreloadError = (event: Event) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    try {
      const lastReloadRaw = sessionStorage.getItem(PRELOAD_RELOAD_GUARD_KEY);
      const lastReloadAt = lastReloadRaw ? Number(lastReloadRaw) : 0;
      if (Number.isFinite(lastReloadAt) && Date.now() - lastReloadAt < PRELOAD_RELOAD_GUARD_MS) {
        return;
      }
      sessionStorage.setItem(PRELOAD_RELOAD_GUARD_KEY, String(Date.now()));
    } catch {
      // sessionStorage 접근 제한 시에도 1회 복구 시도
    }
    event.preventDefault();
    void applyAppUpdate({ reload: options?.reload });
  };

  const initialTimer = window.setTimeout(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, INITIAL_UPDATE_CHECK_DELAY_MS);

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, APP_UPDATE_INTERVAL_MS);

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', handleOnline);
  window.addEventListener('vite:preloadError', handlePreloadError);

  const cleanup = () => {
    window.clearTimeout(initialTimer);
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('vite:preloadError', handlePreloadError);
    if (monitorCleanup === cleanup) {
      monitorCleanup = null;
    }
  };

  monitorCleanup = cleanup;
  return cleanup;
}

/** 단위 테스트 간 내부 PWA 업데이트 스토어 상태를 초기화한다 */
export function resetPwaUpdateStateForTest() {
  if (monitorCleanup) {
    monitorCleanup();
  }
  controllerChangeAttached = false;
  hadControllerAtRegister = false;
  lastUpdateCheckAt = 0;
  activeCheckPromise = null;
  pwaUpdateState = {
    currentBuildId: getCurrentAppBuildId(),
    latestBuildId: null,
    updateAvailable: false,
    dismissed: false,
    isChecking: false,
    isApplying: false,
  };
  for (const listener of updateListeners) {
    listener();
  }
}

/** PWA 앱 업데이트 감지 상태 및 수동 확인·적용·캐시 새로고침 액션을 제공하는 훅 */
export function usePwaUpdate() {
  const snapshot = useSyncExternalStore(subscribePwaUpdate, getPwaUpdateSnapshot);

  const checkNow = useCallback(() => checkForAppUpdate({ force: true }), []);
  const applyUpdate = useCallback(() => applyAppUpdate(), []);
  const clearCacheAndReload = useCallback(() => applyAppUpdate({ clearCaches: true }), []);

  return {
    ...snapshot,
    checkNow,
    applyUpdate,
    clearCacheAndReload,
    dismissUpdateBanner: dismissPwaUpdateBanner,
  };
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
      setStatusMessage('약이음 앱이 기기에 설치되었습니다.');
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
          setStatusMessage('약이음 앱 설치를 완료했습니다.');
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
