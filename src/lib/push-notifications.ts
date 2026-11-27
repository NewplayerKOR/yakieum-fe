import { isAppBadgeSupported } from '@/lib/app-badge';
import * as notificationService from '@/services/notification.service';
import type {
  PushSubscriptionRequest,
  PushSubscriptionResponse,
} from '@/services/notification.service';

export type PushSupportIssue =
  | 'supported'
  | 'unsupported-browser'
  | 'insecure-context'
  | 'missing-vapid-key';

export interface PushEnvironmentStatus {
  supported: boolean;
  issue: PushSupportIssue;
  permission: NotificationPermission | 'unsupported';
  message: string | null;
}

export type PushPlatformHint =
  | 'android-samsung'
  | 'android-chrome'
  | 'ios-safari'
  | 'desktop';

export interface PushDiagnosticsSnapshot {
  platformHint: PushPlatformHint;
  isStandalone: boolean;
  permission: NotificationPermission | 'unsupported';
  serviceWorkerActive: boolean;
  hasSubscription: boolean;
  subscriptionEndpointHost: string | null;
  appBadgeSupported: boolean;
}

export interface LocalOsNotificationTestResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  activeCount: number | null;
  message: string;
}

interface ExtendedNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  vibrate?: number[];
  timestamp?: number;
}

export function getVapidPublicKey(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
}

export function isVapidKeyConfigured(key: string = getVapidPublicKey()): boolean {
  return Boolean(key) && key !== 'your_vapid_public_key';
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) {
    return '';
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function toUint8Array(value: ArrayBuffer | ArrayBufferView | null | undefined): Uint8Array | null {
  if (!value) {
    return null;
  }
  if (value instanceof Uint8Array) {
    return value;
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  return null;
}

/** 기존 브라우저 구독의 applicationServerKey가 현재 VAPID 공개키와 일치하는지 판별한다 */
export function hasMatchingApplicationServerKey(
  subscription: PushSubscription,
  expectedKeyBytes: Uint8Array,
): boolean {
  const rawKey = (
    subscription.options as
      | { applicationServerKey?: ArrayBuffer | ArrayBufferView | null }
      | undefined
  )?.applicationServerKey;
  const currentBytes = toUint8Array(rawKey);
  if (!currentBytes || currentBytes.byteLength === 0) {
    return true;
  }
  if (currentBytes.byteLength !== expectedKeyBytes.byteLength) {
    return false;
  }
  for (let i = 0; i < currentBytes.byteLength; i += 1) {
    if (currentBytes[i] !== expectedKeyBytes[i]) {
      return false;
    }
  }
  return true;
}

function extractSubscriptionPayload(subscription: PushSubscription): PushSubscriptionRequest | null {
  const json = typeof subscription.toJSON === 'function' ? subscription.toJSON() : {};
  const p256dh = json.keys?.p256dh || arrayBufferToBase64(subscription.getKey?.('p256dh') ?? null);
  const auth = json.keys?.auth || arrayBufferToBase64(subscription.getKey?.('auth') ?? null);

  if (!subscription.endpoint || !p256dh || !auth) {
    return null;
  }

  return {
    endpoint: subscription.endpoint,
    p256dh,
    auth,
    userAgent: navigator.userAgent,
  };
}

export function getPushEnvironmentStatus(): PushEnvironmentStatus {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      issue: 'unsupported-browser',
      permission: 'unsupported',
      message: '브라우저 환경에서만 기기 알림을 설정할 수 있습니다.',
    };
  }

  const hasNotification = 'Notification' in window;
  const hasServiceWorker = 'serviceWorker' in navigator;
  const hasPushManager = 'PushManager' in window;

  if (!hasNotification || !hasServiceWorker || !hasPushManager) {
    return {
      supported: false,
      issue: 'unsupported-browser',
      permission: hasNotification ? window.Notification.permission : 'unsupported',
      message:
        "현재 브라우저는 기기 알림을 지원하지 않습니다. iOS Safari에서는 '홈 화면에 추가' 후 설치된 앱에서 알림을 켤 수 있습니다.",
    };
  }

  if (!window.isSecureContext) {
    return {
      supported: false,
      issue: 'insecure-context',
      permission: window.Notification.permission,
      message: '기기 알림은 HTTPS 또는 localhost 보안 환경에서만 사용할 수 있습니다.',
    };
  }

  if (!isVapidKeyConfigured()) {
    return {
      supported: false,
      issue: 'missing-vapid-key',
      permission: window.Notification.permission,
      message: '알림 서버 연결 키(VITE_VAPID_PUBLIC_KEY)가 설정되지 않아 이 기기 알림을 켤 수 없습니다.',
    };
  }

  return {
    supported: true,
    issue: 'supported',
    permission: window.Notification.permission,
    message: null,
  };
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration?.pushManager) {
      return null;
    }
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeWebPush(): Promise<PushSubscriptionResponse> {
  const status = getPushEnvironmentStatus();
  if (!status.supported) {
    throw new Error(status.message ?? '기기 알림을 사용할 수 없는 환경입니다.');
  }

  let permission = window.Notification.permission;
  if (permission === 'default') {
    permission = await window.Notification.requestPermission();
  }

  if (permission !== 'granted') {
    throw new Error(
      '브라우저 알림 권한이 거부되었습니다. 브라우저 사이트 설정에서 알림 권한을 허용한 뒤 다시 시도해 주세요.',
    );
  }

  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const registration = await navigator.serviceWorker.ready;
  const expectedKeyBytes = urlBase64ToUint8Array(getVapidPublicKey());
  let subscription = await registration.pushManager.getSubscription();

  if (subscription && !hasMatchingApplicationServerKey(subscription, expectedKeyBytes)) {
    if (typeof subscription.unsubscribe === 'function') {
      await subscription.unsubscribe();
    }
    subscription = null;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKeyBytes,
    });
  }

  const payload = extractSubscriptionPayload(subscription);
  if (!payload) {
    throw new Error('브라우저 알림 연결 정보를 읽지 못했습니다.');
  }

  return notificationService.registerPushSubscription(payload);
}

/**
 * 로그인·세션 복구 시 브라우저에 이미 활성 Web Push 구독이 존재하고 권한이 granted이며
 * 사용자 전체 알림(pushEnabled)이 켜져 있으면 백엔드에 멱등 재동기화한다.
 */
export async function syncExistingPushSubscription(options?: {
  pushEnabled?: boolean;
}): Promise<PushSubscriptionResponse | null> {
  if (options?.pushEnabled === false) {
    return null;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const status = getPushEnvironmentStatus();
  if (!status.supported || status.permission !== 'granted') {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration?.pushManager) {
      return null;
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      return null;
    }

    const expectedKeyBytes = urlBase64ToUint8Array(getVapidPublicKey());
    if (!hasMatchingApplicationServerKey(subscription, expectedKeyBytes)) {
      if (typeof subscription.unsubscribe === 'function') {
        await subscription.unsubscribe();
      }
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKeyBytes,
      });
    }

    const payload = extractSubscriptionPayload(subscription);
    if (!payload) {
      return null;
    }

    return await notificationService.registerPushSubscription(payload);
  } catch {
    return null;
  }
}

export async function unsubscribeWebPush(): Promise<boolean> {
  const subscription = await getActivePushSubscription();
  if (!subscription) {
    return false;
  }

  try {
    await notificationService.deletePushSubscription(subscription.endpoint);
  } finally {
    if (typeof subscription.unsubscribe === 'function') {
      await subscription.unsubscribe().catch(() => false);
    }
  }
  return true;
}

/** User-Agent 및 터치 포인트를 기준으로 모바일 OS·브라우저 플랫폼 힌트를 판별한다 */
export function detectPushPlatformHint(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  maxTouchPoints: number = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
): PushPlatformHint {
  if (/SamsungBrowser/i.test(userAgent)) {
    return 'android-samsung';
  }
  if (/Android/i.test(userAgent)) {
    return 'android-chrome';
  }
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) {
    return 'ios-safari';
  }
  return 'desktop';
}

/** 구독 endpoint URL에서 토큰·경로·쿼리를 제거하고 호스트명만 마스킹 추출한다 */
export function maskSubscriptionEndpointHost(endpoint: string | null | undefined): string | null {
  if (!endpoint || typeof endpoint !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(endpoint);
    return parsed.hostname || null;
  } catch {
    return null;
  }
}

function isStandaloneDisplayMode(): boolean {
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
 * 현재 기기의 PWA 실행 모드·플랫폼·권한·구독 호스트(마스킹)·배지 지원 여부를 수집한다.
 */
export async function getPushDiagnostics(): Promise<PushDiagnosticsSnapshot> {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  const permission: NotificationPermission | 'unsupported' =
    hasWindow && 'Notification' in window ? window.Notification.permission : 'unsupported';

  let serviceWorkerActive = false;
  let subscription: PushSubscription | null = null;

  if (hasNavigator && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      serviceWorkerActive = Boolean(registration?.active);
      if (registration?.pushManager && typeof registration.pushManager.getSubscription === 'function') {
        subscription = await registration.pushManager.getSubscription();
      }
    } catch {
      serviceWorkerActive = false;
      subscription = null;
    }
  }

  return {
    platformHint: detectPushPlatformHint(),
    isStandalone: isStandaloneDisplayMode(),
    permission,
    serviceWorkerActive,
    hasSubscription: Boolean(subscription),
    subscriptionEndpointHost: maskSubscriptionEndpointHost(subscription?.endpoint),
    appBadgeSupported: isAppBadgeSupported(),
  };
}

/**
 * 백엔드·네트워크 없이 현재 기기 ServiceWorkerRegistration.showNotification()을 직접 호출해
 * OS 상단 알림바 노출 가능 여부를 분리 검증한다(오프라인 실행 허용).
 */
export async function sendLocalOsNotificationTest(): Promise<LocalOsNotificationTestResult> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator)
  ) {
    return {
      ok: false,
      permission:
        typeof window !== 'undefined' && 'Notification' in window
          ? window.Notification.permission
          : 'unsupported',
      activeCount: null,
      message:
        '현재 브라우저는 기기 OS 알림창 직접 점검을 지원하지 않습니다. 설치된 PWA 또는 지원 브라우저에서 다시 시도해 주세요.',
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      permission: window.Notification.permission,
      activeCount: null,
      message: '기기 OS 알림창 직접 점검은 HTTPS 또는 localhost 보안 환경에서만 실행할 수 있습니다.',
    };
  }

  let permission = window.Notification.permission;
  if (permission === 'default' && typeof window.Notification.requestPermission === 'function') {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = window.Notification.permission;
    }
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      activeCount: null,
      message:
        '브라우저 알림 권한이 허용되지 않았습니다. 브라우저 사이트 설정에서 알림 권한을 허용한 뒤 다시 점검해 주세요.',
    };
  }

  try {
    let registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      registration = await navigator.serviceWorker.ready;
    } else if (typeof registration.showNotification !== 'function') {
      registration = await navigator.serviceWorker.ready;
    }

    if (!registration || typeof registration.showNotification !== 'function') {
      return {
        ok: false,
        permission,
        activeCount: null,
        message: '서비스 워커가 아직 준비되지 않았습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.',
      };
    }

    const tag = 'yakieum-local-os-test';
    const options: ExtendedNotificationOptions = {
      body: '이 알림이 기기 상단 알림바에 보이면 OS 알림 표시 기능은 정상입니다.',
      tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-monochrome.png',
      renotify: true,
      silent: false,
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
      data: {
        url: '/settings?tab=notifications',
        type: 'TEST_NOTIFICATION',
      },
    };

    await registration.showNotification('[약이음] 기기 OS 알림창 점검', options);

    let activeCount: number | null = null;
    if (typeof registration.getNotifications === 'function') {
      try {
        const activeList = await registration.getNotifications({ tag });
        activeCount = Array.isArray(activeList) ? activeList.length : null;
      } catch {
        activeCount = null;
      }
    }

    const activeSuffix =
      activeCount !== null && activeCount > 0 ? ` (활성 알림 ${activeCount}건 확인)` : '';

    return {
      ok: true,
      permission,
      activeCount,
      message: `기기 로컬 OS 알림창을 호출했습니다${activeSuffix}. 상단 알림바에 보이지 않으면 아래 Android/iOS OS 설정 안내를 확인해 주세요.`,
    };
  } catch {
    return {
      ok: false,
      permission,
      activeCount: 0,
      message:
        '기기 OS 알림창 표시에 실패했습니다. 기기 설정에서 브라우저·약이음 앱 알림과 팝업 허용 상태를 확인해 주세요.',
    };
  }
}
