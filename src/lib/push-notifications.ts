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
