import * as notificationService from '@/services/notification.service';
import type { PushSubscriptionResponse } from '@/services/notification.service';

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

export function getPushEnvironmentStatus(): PushEnvironmentStatus {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      issue: 'unsupported-browser',
      permission: 'unsupported',
      message: '브라우저 환경에서만 Web Push 알림을 설정할 수 있습니다.',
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
        "현재 브라우저는 Web Push 알림을 지원하지 않습니다. iOS Safari에서는 '홈 화면에 추가' 후 설치된 앱에서 활성화할 수 있습니다.",
    };
  }

  if (!window.isSecureContext) {
    return {
      supported: false,
      issue: 'insecure-context',
      permission: window.Notification.permission,
      message: 'Web Push 알림은 HTTPS 또는 localhost 보안 환경에서만 사용할 수 있습니다.',
    };
  }

  if (!isVapidKeyConfigured()) {
    return {
      supported: false,
      issue: 'missing-vapid-key',
      permission: window.Notification.permission,
      message: 'Web Push 공개 키(VITE_VAPID_PUBLIC_KEY)가 설정되지 않아 구독을 시작할 수 없습니다.',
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
    throw new Error(status.message ?? 'Web Push 알림을 사용할 수 없는 환경입니다.');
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
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(getVapidPublicKey()),
    });
  }

  const json = typeof subscription.toJSON === 'function' ? subscription.toJSON() : {};
  const p256dh = json.keys?.p256dh || arrayBufferToBase64(subscription.getKey?.('p256dh') ?? null);
  const auth = json.keys?.auth || arrayBufferToBase64(subscription.getKey?.('auth') ?? null);

  if (!subscription.endpoint || !p256dh || !auth) {
    throw new Error('브라우저 푸시 구독 키 정보를 읽지 못했습니다.');
  }

  return notificationService.registerPushSubscription({
    endpoint: subscription.endpoint,
    p256dh,
    auth,
    userAgent: navigator.userAgent,
  });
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
