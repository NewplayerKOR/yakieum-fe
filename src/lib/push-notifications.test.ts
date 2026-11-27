import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as notificationService from '@/services/notification.service';
import {
  getPushEnvironmentStatus,
  subscribeWebPush,
  syncExistingPushSubscription,
  unsubscribeWebPush,
  urlBase64ToUint8Array,
} from './push-notifications';

describe('Web Push 구독 및 환경 검증 유틸리티', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('Base64URL 문자열을 applicationServerKey용 Uint8Array로 정확히 변환한다', () => {
    // "hello" Base64URL: "aGVsbG8"
    const decoded = urlBase64ToUint8Array('aGVsbG8');
    expect(Array.from(decoded)).toEqual([104, 101, 108, 108, 111]);
  });

  it('브라우저 지원/보안 컨텍스트/VAPID 키 누락 여부를 정확히 판별한다', () => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { permission: 'default', requestPermission: vi.fn() },
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManagerMock() {},
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn(),
        getRegistration: vi.fn(),
        ready: Promise.resolve({}),
      },
    });

    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'your_vapid_public_key');
    const missingKey = getPushEnvironmentStatus();
    expect(missingKey.supported).toBe(false);
    expect(missingKey.issue).toBe('missing-vapid-key');
    expect(missingKey.message).toContain('알림 서버 연결 키(VITE_VAPID_PUBLIC_KEY)가 설정되지 않아');

    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8');
    const ok = getPushEnvironmentStatus();
    expect(ok.supported).toBe(true);
    expect(ok.issue).toBe('supported');
  });

  it('알림 권한 허용 시 구독 생성 후 POST /v1/notifications/subscriptions를 호출하고 해제 시 DELETE를 호출한다', async () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'aGVsbG8');
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManagerMock() {},
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {
        permission: 'default',
        requestPermission: vi.fn().mockResolvedValue('granted'),
      },
    });

    const unsubscribeMock = vi.fn().mockResolvedValue(true);
    const fakeSubscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
        keys: {
          p256dh: 'p256dh-test-key',
          auth: 'auth-test-key',
        },
      }),
      unsubscribe: unsubscribeMock,
    } as unknown as PushSubscription;

    const pushManagerMock = {
      getSubscription: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(fakeSubscription),
      subscribe: vi.fn().mockResolvedValue(fakeSubscription),
    };

    const registration = { pushManager: pushManagerMock };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue(registration),
        getRegistration: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
      },
    });

    const registerSpy = vi
      .spyOn(notificationService, 'registerPushSubscription')
      .mockResolvedValueOnce({
        subscriptionId: 701,
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
        active: true,
      });
    const deleteSpy = vi
      .spyOn(notificationService, 'deletePushSubscription')
      .mockResolvedValueOnce(null);

    const subscribed = await subscribeWebPush();
    expect(subscribed.subscriptionId).toBe(701);
    expect(pushManagerMock.subscribe).toHaveBeenCalledTimes(1);
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
        p256dh: 'p256dh-test-key',
        auth: 'auth-test-key',
      }),
    );

    const unsubscribed = await unsubscribeWebPush();
    expect(unsubscribed).toBe(true);
    expect(deleteSpy).toHaveBeenCalledWith('https://fcm.googleapis.com/fcm/send/test-endpoint');
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });

  it('브라우저 알림 권한이 거부(denied)된 경우 안내 에러를 던진다', async () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'aGVsbG8');
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManagerMock() {},
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {
        permission: 'denied',
        requestPermission: vi.fn().mockResolvedValue('denied'),
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn(),
        getRegistration: vi.fn(),
        ready: Promise.resolve({}),
      },
    });

    await expect(subscribeWebPush()).rejects.toThrow(/브라우저 알림 권한이 거부되었습니다/);
  });

  it('기존 구독의 applicationServerKey가 현재 VITE_VAPID_PUBLIC_KEY와 다르면 자동 unsubscribe 후 재구독한다', async () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'bmV3LWtleQ'); // "new-key"
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManagerMock() {},
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {
        permission: 'granted',
        requestPermission: vi.fn().mockResolvedValue('granted'),
      },
    });

    const oldUnsubscribeMock = vi.fn().mockResolvedValue(true);
    const oldSubscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/old-endpoint',
      options: {
        applicationServerKey: urlBase64ToUint8Array('b2xkLWtleQ').buffer, // "old-key"
      },
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/old-endpoint',
        keys: { p256dh: 'old-p256dh', auth: 'old-auth' },
      }),
      unsubscribe: oldUnsubscribeMock,
    } as unknown as PushSubscription;

    const newSubscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/new-endpoint',
      options: {
        applicationServerKey: urlBase64ToUint8Array('bmV3LWtleQ').buffer,
      },
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/new-endpoint',
        keys: { p256dh: 'new-p256dh', auth: 'new-auth' },
      }),
      unsubscribe: vi.fn().mockResolvedValue(true),
    } as unknown as PushSubscription;

    const pushManagerMock = {
      getSubscription: vi.fn().mockResolvedValue(oldSubscription),
      subscribe: vi.fn().mockResolvedValue(newSubscription),
    };
    const registration = { pushManager: pushManagerMock };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn().mockResolvedValue(registration),
        getRegistration: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
      },
    });

    const registerSpy = vi
      .spyOn(notificationService, 'registerPushSubscription')
      .mockResolvedValueOnce({
        subscriptionId: 802,
        endpoint: 'https://fcm.googleapis.com/fcm/send/new-endpoint',
        active: true,
      });

    const result = await subscribeWebPush();
    expect(result.subscriptionId).toBe(802);
    expect(oldUnsubscribeMock).toHaveBeenCalledTimes(1);
    expect(pushManagerMock.subscribe).toHaveBeenCalledTimes(1);
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: 'https://fcm.googleapis.com/fcm/send/new-endpoint',
        p256dh: 'new-p256dh',
        auth: 'new-auth',
      }),
    );
  });

  it('syncExistingPushSubscription은 granted·활성 구독·pushEnabled=true일 때만 백엔드에 멱등 재동기화한다', async () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'aGVsbG8');
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManagerMock() {},
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: {
        permission: 'granted',
        requestPermission: vi.fn(),
      },
    });

    const activeSubscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/synced-endpoint',
      options: {
        applicationServerKey: urlBase64ToUint8Array('aGVsbG8').buffer,
      },
      toJSON: () => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/synced-endpoint',
        keys: { p256dh: 'sync-p256dh', auth: 'sync-auth' },
      }),
      unsubscribe: vi.fn().mockResolvedValue(true),
    } as unknown as PushSubscription;

    const pushManagerMock = {
      getSubscription: vi.fn().mockResolvedValue(activeSubscription),
      subscribe: vi.fn(),
    };
    const registration = { pushManager: pushManagerMock };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: vi.fn(),
        getRegistration: vi.fn().mockResolvedValue(registration),
        ready: Promise.resolve(registration),
      },
    });

    const registerSpy = vi
      .spyOn(notificationService, 'registerPushSubscription')
      .mockResolvedValue({
        subscriptionId: 901,
        endpoint: 'https://fcm.googleapis.com/fcm/send/synced-endpoint',
        active: true,
      });

    // pushEnabled: false -> 동기화 건너뜀
    const skipped = await syncExistingPushSubscription({ pushEnabled: false });
    expect(skipped).toBeNull();
    expect(registerSpy).not.toHaveBeenCalled();

    // granted + 활성 구독 + pushEnabled: true -> 멱등 동기화 수행
    const synced = await syncExistingPushSubscription({ pushEnabled: true });
    expect(synced?.subscriptionId).toBe(901);
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: 'https://fcm.googleapis.com/fcm/send/synced-endpoint',
      }),
    );

    // 기존 구독이 없으면 새 구독을 생성하지 않고 null 반환
    pushManagerMock.getSubscription.mockResolvedValueOnce(null);
    const noSub = await syncExistingPushSubscription({ pushEnabled: true });
    expect(noSub).toBeNull();
    expect(pushManagerMock.subscribe).not.toHaveBeenCalled();
  });
});
