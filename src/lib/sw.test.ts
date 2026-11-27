import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';

type ListenerFn = (event: unknown) => void;

function createMockResponse(body: string, init?: { status?: number; ok?: boolean; type?: string }) {
  return {
    body,
    status: init?.status ?? 200,
    ok: init?.ok ?? true,
    type: init?.type ?? 'basic',
    clone() {
      return createMockResponse(body, init);
    },
  };
}

function loadServiceWorker() {
  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const code = fs.readFileSync(swPath, 'utf8');

  const listeners = new Map<string, ListenerFn>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const getNotifications = vi.fn().mockResolvedValue([{ tag: 'yakieum-notification' }]);
  const pushSubscribe = vi.fn().mockResolvedValue({
    endpoint: 'https://fcm.googleapis.com/fcm/send/rotated-endpoint',
  });
  const setAppBadge = vi.fn().mockResolvedValue(undefined);
  const navigateMock = vi.fn().mockImplementation(async (nextUrl: string) => ({
    url: nextUrl,
    focus: vi.fn().mockResolvedValue(undefined),
  }));
  const focusMock = vi.fn().mockResolvedValue(undefined);
  const matchAllMock = vi.fn().mockResolvedValue([]);
  const openWindowMock = vi.fn().mockResolvedValue(undefined);

  const cacheStores = new Map<string, Map<string, ReturnType<typeof createMockResponse>>>();
  const getOrCreateStore = (cacheName: string) => {
    let store = cacheStores.get(cacheName);
    if (!store) {
      store = new Map();
      cacheStores.set(cacheName, store);
    }
    return store;
  };
  const normalizeRequestKey = (reqOrUrl: string | { url: string }) => {
    const raw = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
    return new URL(raw, 'https://yakieum.example').toString();
  };

  const mockCaches = {
    open: vi.fn(async (cacheName: string) => {
      const store = getOrCreateStore(cacheName);
      return {
        addAll: vi.fn(async (urls: string[]) => {
          for (const url of urls) {
            store.set(normalizeRequestKey(url), createMockResponse(`cached:${url}`));
          }
        }),
        add: vi.fn(async (url: string) => {
          store.set(normalizeRequestKey(url), createMockResponse(`cached:${url}`));
        }),
        match: vi.fn(async (reqOrUrl: string | { url: string }) => {
          return store.get(normalizeRequestKey(reqOrUrl));
        }),
        put: vi.fn(async (reqOrUrl: string | { url: string }, res: ReturnType<typeof createMockResponse>) => {
          store.set(normalizeRequestKey(reqOrUrl), res);
        }),
      };
    }),
    keys: vi.fn(async () => Array.from(cacheStores.keys())),
    delete: vi.fn(async (cacheName: string) => cacheStores.delete(cacheName)),
  };

  const fetchMock = vi.fn(async (req: { url: string }) =>
    createMockResponse(`network:${req.url}`),
  );

    const mockSelf = {
    location: { origin: 'https://yakieum.example' },
    navigator: {
      setAppBadge,
    },
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn().mockResolvedValue(undefined),
      matchAll: matchAllMock,
      openWindow: openWindowMock,
    },
    registration: {
      showNotification,
      getNotifications,
      pushManager: {
        subscribe: pushSubscribe,
      },
    },
    caches: mockCaches,
    addEventListener(type: string, handler: ListenerFn) {
      listeners.set(type, handler);
    },
  };

  vm.runInNewContext(code, {
    self: mockSelf,
    fetch: fetchMock,
    URL,
  });

  return {
    listeners,
    skipWaiting: mockSelf.skipWaiting,
    showNotification,
    getNotifications,
    pushSubscribe,
    setAppBadge,
    matchAllMock,
    openWindowMock,
    navigateMock,
    focusMock,
    cacheStores,
    mockCaches,
    fetchMock,
  };
}

describe('Service Worker (public/sw.js) Web Push 및 알림 클릭 라우팅', () => {
  it('push 이벤트 수신 시 WebPushPayload를 파싱해 알림을 표시한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    expect(pushHandler).toBeDefined();

    const waitPromises: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '복약 시간 알림',
          body: '어머니님의 [타이레놀 500mg] 복용 시간입니다.',
          url: '/profiles/12/intake-logs',
          tag: 'intake-reminder-1001',
          data: {
            type: 'INTAKE_REMINDER',
            profileId: 12,
            intakeLogId: 1001,
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
    });

    await Promise.all(waitPromises);
    expect(sw.showNotification).toHaveBeenCalledWith(
      '복약 시간 알림',
      expect.objectContaining({
        body: '어머니님의 [타이레놀 500mg] 복용 시간입니다.',
        tag: 'intake-reminder-1001',
        data: expect.objectContaining({
          url: '/profiles/12/intake-logs',
          type: 'INTAKE_REMINDER',
          profileId: 12,
          intakeLogId: 1001,
        }),
      }),
    );
  });

  it('notificationclick 시 INTAKE_SNOOZE_REMINDER와 CAREGIVER_MISSED_ALERT 대상 경로로 이동한다', async () => {
    const sw = loadServiceWorker();
    const clickHandler = sw.listeners.get('notificationclick');
    expect(clickHandler).toBeDefined();

    // Case 1: 기존 열린 창이 있는 경우 navigate + focus
    sw.matchAllMock.mockResolvedValueOnce([
      {
        url: 'https://yakieum.example/',
        navigate: sw.navigateMock,
        focus: sw.focusMock,
      },
    ]);

    const closeSnooze = vi.fn();
    const snoozePromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: closeSnooze,
        data: {
          type: 'INTAKE_SNOOZE_REMINDER',
          profileId: 12,
          intakeLogId: 1002,
          snoozeCount: 1,
        },
      },
      waitUntil: (p: Promise<unknown>) => snoozePromises.push(p),
    });

    await Promise.all(snoozePromises);
    expect(closeSnooze).toHaveBeenCalledTimes(1);
    expect(sw.navigateMock).toHaveBeenCalledWith(
      'https://yakieum.example/profiles/12/intake-logs?intakeLogId=1002&notificationType=INTAKE_SNOOZE_REMINDER',
    );

    // Case 2: 열린 창이 없는 경우 openWindow(외부 URL 주입 방어 포함)
    sw.matchAllMock.mockResolvedValueOnce([]);
    const missedPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: vi.fn(),
        data: {
          url: 'https://evil.example/phishing',
          type: 'CAREGIVER_MISSED_ALERT',
          profileId: 15,
          intakeLogId: 1099,
        },
      },
      waitUntil: (p: Promise<unknown>) => missedPromises.push(p),
    });

    await Promise.all(missedPromises);
    expect(sw.openWindowMock).toHaveBeenCalledWith(
      'https://yakieum.example/profiles/15/intake-logs?intakeLogId=1099&notificationType=CAREGIVER_MISSED_ALERT',
    );
  });

  it('v1.2.0 묶음 Web Push 페이로드(intakeLogIds, count, groupName)를 파싱하고 클릭 시 묶음 쿼리를 안전하게 전달한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    const clickHandler = sw.listeners.get('notificationclick');
    expect(pushHandler).toBeDefined();
    expect(clickHandler).toBeDefined();

    const pushPromises: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '복약 시간 알림',
          body: '어머니님의 [비염약 · 코싹정 외 2건] 복용 시간입니다.',
          url: '/profiles/12/intake-logs',
          tag: 'intake-group-12-rhinitis',
          data: {
            type: 'INTAKE_REMINDER',
            profileId: 12,
            intakeLogId: 1001,
            intakeLogIds: [1001, 1002, 1003],
            count: 3,
            groupName: '비염약',
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => pushPromises.push(p),
    });

    await Promise.all(pushPromises);
    expect(sw.showNotification).toHaveBeenCalledWith(
      '복약 시간 알림',
      expect.objectContaining({
        data: expect.objectContaining({
          intakeLogId: 1001,
          intakeLogIds: [1001, 1002, 1003],
          count: 3,
          groupName: '비염약',
        }),
      }),
    );

    const passedNotificationData = sw.showNotification.mock.calls[0][1].data;

    sw.matchAllMock.mockResolvedValueOnce([]);
    const clickPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: vi.fn(),
        data: passedNotificationData,
      },
      waitUntil: (p: Promise<unknown>) => clickPromises.push(p),
    });

    await Promise.all(clickPromises);
    const openedUrl = new URL(sw.openWindowMock.mock.calls[0][0] as string);
    expect(openedUrl.pathname).toBe('/profiles/12/intake-logs');
    expect(openedUrl.searchParams.get('intakeLogId')).toBe('1001');
    expect(openedUrl.searchParams.get('intakeLogIds')).toBe('1001,1002,1003');
    expect(openedUrl.searchParams.get('groupName')).toBe('비염약');
    expect(openedUrl.searchParams.get('notificationType')).toBe('INTAKE_REMINDER');

    // groupName이 null인 동시간대 묶음 알림은 groupName 쿼리를 붙이지 않는다
    sw.matchAllMock.mockResolvedValueOnce([]);
    const ungroupedPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: vi.fn(),
        data: {
          type: 'CAREGIVER_MISSED_ALERT',
          profileId: 12,
          intakeLogId: 2001,
          intakeLogIds: [2001, 2002],
          count: 2,
          groupName: null,
        },
      },
      waitUntil: (p: Promise<unknown>) => ungroupedPromises.push(p),
    });

    await Promise.all(ungroupedPromises);
    const secondUrl = new URL(sw.openWindowMock.mock.calls[1][0] as string);
    expect(secondUrl.searchParams.get('intakeLogIds')).toBe('2001,2002');
    expect(secondUrl.searchParams.has('groupName')).toBe(false);
    expect(secondUrl.searchParams.get('notificationType')).toBe('CAREGIVER_MISSED_ALERT');
  });

  it('v1.4.0 CAREGIVER_TAKEN_ALERT 단건·묶음 페이로드에서 checkedByUserName을 파싱하고 클릭 URL에 안전하게 전달한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    const clickHandler = sw.listeners.get('notificationclick');
    expect(pushHandler).toBeDefined();
    expect(clickHandler).toBeDefined();

    // Case 1: 단건 CAREGIVER_TAKEN_ALERT
    const singlePushPromises: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '가족 대리 복약 완료',
          body: '어머니님의 [비염약 · 코싹정] 복약을 홍길동님이 완료 기록했습니다.',
          url: '/profiles/12/intake-logs',
          tag: 'intake-taken-3001',
          data: {
            type: 'CAREGIVER_TAKEN_ALERT',
            profileId: 12,
            intakeLogId: 3001,
            intakeLogIds: [3001],
            count: 1,
            groupName: '비염약',
            checkedByUserName: '  홍길동  ',
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => singlePushPromises.push(p),
    });

    await Promise.all(singlePushPromises);
    expect(sw.showNotification).toHaveBeenCalledWith(
      '가족 대리 복약 완료',
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'CAREGIVER_TAKEN_ALERT',
          profileId: 12,
          intakeLogId: 3001,
          checkedByUserName: '홍길동',
        }),
      }),
    );

    const singleData = sw.showNotification.mock.calls[0][1].data;
    sw.matchAllMock.mockResolvedValueOnce([]);
    const singleClickPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: { close: vi.fn(), data: singleData },
      waitUntil: (p: Promise<unknown>) => singleClickPromises.push(p),
    });
    await Promise.all(singleClickPromises);

    const singleUrl = new URL(sw.openWindowMock.mock.calls[0][0] as string);
    expect(singleUrl.pathname).toBe('/profiles/12/intake-logs');
    expect(singleUrl.searchParams.get('intakeLogId')).toBe('3001');
    expect(singleUrl.searchParams.has('intakeLogIds')).toBe(false);
    expect(singleUrl.searchParams.get('notificationType')).toBe('CAREGIVER_TAKEN_ALERT');
    expect(singleUrl.searchParams.get('checkedByUserName')).toBe('홍길동');

    // Case 2: 다건 묶음 CAREGIVER_TAKEN_ALERT
    sw.matchAllMock.mockResolvedValueOnce([]);
    const batchClickPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: vi.fn(),
        data: {
          type: 'CAREGIVER_TAKEN_ALERT',
          profileId: 12,
          intakeLogId: 3001,
          intakeLogIds: [3001, 3002, 3003],
          count: 3,
          groupName: '비염약',
          checkedByUserName: '김보호',
        },
      },
      waitUntil: (p: Promise<unknown>) => batchClickPromises.push(p),
    });
    await Promise.all(batchClickPromises);

    const batchUrl = new URL(sw.openWindowMock.mock.calls[1][0] as string);
    expect(batchUrl.pathname).toBe('/profiles/12/intake-logs');
    expect(batchUrl.searchParams.get('intakeLogId')).toBe('3001');
    expect(batchUrl.searchParams.get('intakeLogIds')).toBe('3001,3002,3003');
    expect(batchUrl.searchParams.get('groupName')).toBe('비염약');
    expect(batchUrl.searchParams.get('notificationType')).toBe('CAREGIVER_TAKEN_ALERT');
    expect(batchUrl.searchParams.get('checkedByUserName')).toBe('김보호');
  });

  it('v1.8.0 LOW_STOCK_ALERT 페이로드의 medicationId·daysRemaining을 파싱하고 /profiles/{profileId}/medications 딥링크로 라우팅한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    const clickHandler = sw.listeners.get('notificationclick');
    expect(pushHandler).toBeDefined();
    expect(clickHandler).toBeDefined();

    const pushPromises: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '약물 소진 임박 알림',
          body: '어머니님의 [혈압약] 잔여량이 2일분 남았습니다.',
          url: '/profiles/12/medications',
          tag: 'low-stock-201',
          data: {
            type: 'LOW_STOCK_ALERT',
            profileId: 12,
            medicationId: 201,
            daysRemaining: 2,
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => pushPromises.push(p),
    });

    await Promise.all(pushPromises);
    expect(sw.showNotification).toHaveBeenCalledWith(
      '약물 소진 임박 알림',
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'LOW_STOCK_ALERT',
          profileId: 12,
          medicationId: 201,
          daysRemaining: 2,
        }),
      }),
    );

    const lowStockData = sw.showNotification.mock.calls[0][1].data;
    sw.matchAllMock.mockResolvedValueOnce([]);
    const clickPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: { close: vi.fn(), data: lowStockData },
      waitUntil: (p: Promise<unknown>) => clickPromises.push(p),
    });
    await Promise.all(clickPromises);

    const openedUrl = new URL(sw.openWindowMock.mock.calls[0][0] as string);
    expect(openedUrl.pathname).toBe('/profiles/12/medications');
    expect(openedUrl.searchParams.get('notificationType')).toBe('LOW_STOCK_ALERT');
    expect(openedUrl.searchParams.get('medicationId')).toBe('201');
  });

  it('push 이벤트에 페이로드가 없거나 평문 텍스트일 때 약이음 기본 알림 제목·태그로 폴백한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    expect(pushHandler).toBeDefined();

    const emptyWaits: Promise<unknown>[] = [];
    pushHandler!({
      data: null,
      waitUntil: (p: Promise<unknown>) => emptyWaits.push(p),
    });
    await Promise.all(emptyWaits);

    expect(sw.showNotification).toHaveBeenNthCalledWith(
      1,
      '약이음 복약 알림',
      expect.objectContaining({
        body: '오늘의 복약 일정을 확인해 주세요.',
        tag: 'yakieum-notification',
      }),
    );

    const textWaits: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => {
          throw new SyntaxError('plain text');
        },
        text: () => '저녁 약 복용 시간입니다.',
      },
      waitUntil: (p: Promise<unknown>) => textWaits.push(p),
    });
    await Promise.all(textWaits);

    expect(sw.showNotification).toHaveBeenNthCalledWith(
      2,
      '약이음 복약 알림',
      expect.objectContaining({
        body: '저녁 약 복용 시간입니다.',
        tag: 'yakieum-notification',
      }),
    );
  });

  it('push 이벤트 수신 시 동일 오리진 열린 창에 YAKIEUM_PUSH_RECEIVED를 브로드캐스트하고 타 오리진은 제외한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    expect(pushHandler).toBeDefined();

    const sameOriginPostMessage = vi.fn();
    const sameOriginSettingsPostMessage = vi.fn();
    const spoofedOriginPostMessage = vi.fn();
    const crossOriginPostMessage = vi.fn();

    sw.matchAllMock.mockResolvedValueOnce([
      { url: 'https://yakieum.example/', postMessage: sameOriginPostMessage },
      { url: 'https://yakieum.example/settings?tab=notifications', postMessage: sameOriginSettingsPostMessage },
      { url: 'https://yakieum.example.evil.com/', postMessage: spoofedOriginPostMessage },
      { url: 'https://other.example/', postMessage: crossOriginPostMessage },
    ]);

    const waitPromises: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '[약이음] 알림 테스트',
          body: '이 기기에서 약이음 복약 알림을 정상적으로 수신할 수 있습니다.',
          url: '/settings?tab=notifications',
          tag: 'yakieum-test-notification',
          data: {
            type: 'TEST_NOTIFICATION',
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
    });

    await Promise.all(waitPromises);
    expect(sw.showNotification).toHaveBeenCalledWith(
      '[약이음] 알림 테스트',
      expect.objectContaining({
        badge: '/icons/badge-monochrome.png',
        silent: false,
        vibrate: [200, 100, 200],
        timestamp: expect.any(Number),
      }),
    );
    expect(sw.getNotifications).toHaveBeenCalledWith({ tag: 'yakieum-test-notification' });
    expect(sw.setAppBadge).not.toHaveBeenCalled();
    expect(sameOriginPostMessage).toHaveBeenCalledWith({
      type: 'YAKIEUM_PUSH_RECEIVED',
      payload: expect.objectContaining({
        title: '[약이음] 알림 테스트',
        body: '이 기기에서 약이음 복약 알림을 정상적으로 수신할 수 있습니다.',
        url: '/settings?tab=notifications',
        tag: 'yakieum-test-notification',
        data: expect.objectContaining({
          type: 'TEST_NOTIFICATION',
        }),
      }),
      meta: {
        osNotification: {
          ok: true,
          error: null,
          activeCount: 1,
        },
      },
    });
    expect(sameOriginSettingsPostMessage).toHaveBeenCalledTimes(1);
    expect(spoofedOriginPostMessage).not.toHaveBeenCalled();
    expect(crossOriginPostMessage).not.toHaveBeenCalled();
  });

  it('push 이벤트에서 showNotification 실패 텔레메트리(meta.osNotification.ok=false)와 실제 알림 setAppBadge(unreadCount ?? 1)를 처리한다', async () => {
    const sw = loadServiceWorker();
    const pushHandler = sw.listeners.get('push');
    expect(pushHandler).toBeDefined();

    // 1. unreadCount 포함 실제 복약 알림 -> setAppBadge(4) 호출 및 showNotification 실패 캡처
    sw.showNotification.mockRejectedValueOnce(new Error('OS notification blocked'));
    const clientPostMessage = vi.fn();
    sw.matchAllMock.mockResolvedValueOnce([
      { url: 'https://yakieum.example/', postMessage: clientPostMessage },
    ]);

    const firstWaits: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '복약 시간 알림',
          body: '아침 약 복용 시간입니다.',
          url: '/profiles/12/intake-logs',
          tag: 'intake-401',
          data: {
            type: 'INTAKE_REMINDER',
            profileId: 12,
            intakeLogId: 401,
            unreadCount: 4,
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => firstWaits.push(p),
    });

    await Promise.all(firstWaits);
    expect(sw.setAppBadge).toHaveBeenNthCalledWith(1, 4);
    expect(clientPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'YAKIEUM_PUSH_RECEIVED',
        payload: expect.objectContaining({
          data: expect.objectContaining({
            unreadCount: 4,
          }),
        }),
        meta: {
          osNotification: {
            ok: false,
            error: 'Error: OS notification blocked',
            activeCount: 0,
          },
        },
      }),
    );

    // 2. unreadCount 미전달 실제 알림 -> 1로 안전 폴백
    sw.matchAllMock.mockResolvedValueOnce([]);
    const secondWaits: Promise<unknown>[] = [];
    pushHandler!({
      data: {
        json: () => ({
          title: '미복용 케어 알림',
          body: '어머니님의 아침 약 미복용 알림입니다.',
          url: '/profiles/12/intake-logs',
          tag: 'missed-402',
          data: {
            type: 'CAREGIVER_MISSED_ALERT',
            profileId: 12,
            intakeLogId: 402,
          },
        }),
      },
      waitUntil: (p: Promise<unknown>) => secondWaits.push(p),
    });

    await Promise.all(secondWaits);
    expect(sw.setAppBadge).toHaveBeenNthCalledWith(2, 1);
  });

  it('pushsubscriptionchange 이벤트 수신 시 기존 applicationServerKey로 자동 재구독하고 동일 오리진 창에 YAKIEUM_PUSH_SUBSCRIPTION_CHANGED를 브로드캐스트한다', async () => {
    const sw = loadServiceWorker();
    const changeHandler = sw.listeners.get('pushsubscriptionchange');
    expect(changeHandler).toBeDefined();

    const sameOriginPostMessage = vi.fn();
    const crossOriginPostMessage = vi.fn();
    sw.matchAllMock.mockResolvedValueOnce([
      { url: 'https://yakieum.example/settings', postMessage: sameOriginPostMessage },
      { url: 'https://other.example/', postMessage: crossOriginPostMessage },
    ]);

    const appServerKey = new Uint8Array([1, 2, 3, 4]).buffer;
    const waitPromises: Promise<unknown>[] = [];
    changeHandler!({
      oldSubscription: {
        options: { applicationServerKey: appServerKey },
      },
      waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
    });

    await Promise.all(waitPromises);
    expect(sw.pushSubscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: appServerKey,
    });
    expect(sameOriginPostMessage).toHaveBeenCalledWith({
      type: 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED',
      payload: { resubscribed: true },
    });
    expect(crossOriginPostMessage).not.toHaveBeenCalled();

    // 재구독 실패 시에도 예외 없이 resubscribed: false 브로드캐스트
    sw.pushSubscribe.mockRejectedValueOnce(new Error('Permission denied'));
    const fallbackPostMessage = vi.fn();
    sw.matchAllMock.mockResolvedValueOnce([
      { url: 'https://yakieum.example/', postMessage: fallbackPostMessage },
    ]);
    const failWaits: Promise<unknown>[] = [];
    changeHandler!({
      oldSubscription: null,
      waitUntil: (p: Promise<unknown>) => failWaits.push(p),
    });

    await Promise.all(failWaits);
    expect(fallbackPostMessage).toHaveBeenCalledWith({
      type: 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED',
      payload: { resubscribed: false },
    });
  });

  it('public/icons/badge-monochrome.png는 96x96 RGBA 투명 배경·순수 흰색 모노크롬 배지 아이콘이다', () => {
    const badgePath = path.resolve(process.cwd(), 'public/icons/badge-monochrome.png');
    const buf = fs.readFileSync(badgePath);

    // PNG 시그니처 + IHDR 96x96 8-bit RGBA(colorType 6)
    expect(Array.from(buf.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(buf.readUInt32BE(16)).toBe(96);
    expect(buf.readUInt32BE(20)).toBe(96);
    expect(buf[24]).toBe(8);
    expect(buf[25]).toBe(6);

    // IDAT 복호화 후 투명 배경(모서리 alpha=0) 및 순수 흰색 전경 검증
    let offset = 8;
    const idatChunks: Buffer[] = [];
    while (offset < buf.length) {
      const length = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
      if (type === 'IDAT') {
        idatChunks.push(buf.subarray(offset + 8, offset + 8 + length));
      }
      offset += 12 + length;
    }
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    const stride = 1 + 96 * 4;
    // 모서리 (0,0) 완전 투명
    expect(raw[4]).toBe(0);

    let whiteOpaquePixels = 0;
    let nonWhiteVisiblePixels = 0;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 96; x += 1) {
        const p = y * stride + 1 + x * 4;
        const r = raw[p];
        const g = raw[p + 1];
        const b = raw[p + 2];
        const a = raw[p + 3];
        if (a > 0) {
          if (r === 255 && g === 255 && b === 255) {
            whiteOpaquePixels += 1;
          } else {
            nonWhiteVisiblePixels += 1;
          }
        }
      }
    }
    expect(whiteOpaquePixels).toBeGreaterThan(500);
    expect(nonWhiteVisiblePixels).toBe(0);
  });

  it('TEST_NOTIFICATION 알림 클릭 시 url이 생략되어도 /settings?tab=notifications로 안전하게 이동한다', async () => {
    const sw = loadServiceWorker();
    const clickHandler = sw.listeners.get('notificationclick');
    expect(clickHandler).toBeDefined();

    sw.matchAllMock.mockResolvedValueOnce([]);
    const clickPromises: Promise<unknown>[] = [];
    clickHandler!({
      notification: {
        close: vi.fn(),
        data: {
          type: 'TEST_NOTIFICATION',
        },
      },
      waitUntil: (p: Promise<unknown>) => clickPromises.push(p),
    });

    await Promise.all(clickPromises);
    const openedUrl = new URL(sw.openWindowMock.mock.calls[0][0] as string);
    expect(openedUrl.pathname).toBe('/settings');
    expect(openedUrl.searchParams.get('tab')).toBe('notifications');
    expect(openedUrl.searchParams.get('notificationType')).toBe('TEST_NOTIFICATION');
  });

  it('install·activate 시 yakieum-app-shell-v3에 App Shell·모노크롬 배지를 프리캐싱하고 이전 v2·v1 및 구 phill-log-* 캐시를 정리한다', async () => {
    const sw = loadServiceWorker();
    sw.cacheStores.set('phill-log-app-shell-v0', new Map());
    sw.cacheStores.set('phill-log-app-shell-v1', new Map());
    sw.cacheStores.set('yakieum-app-shell-v0', new Map());
    sw.cacheStores.set('yakieum-app-shell-v1', new Map());
    sw.cacheStores.set('yakieum-app-shell-v2', new Map());
    sw.cacheStores.set('third-party-cache', new Map());

    const installHandler = sw.listeners.get('install');
    const activateHandler = sw.listeners.get('activate');
    expect(installHandler).toBeDefined();
    expect(activateHandler).toBeDefined();

    const installWaits: Promise<unknown>[] = [];
    installHandler!({ waitUntil: (p: Promise<unknown>) => installWaits.push(p) });
    await Promise.all(installWaits);

    const activeStore = sw.cacheStores.get('yakieum-app-shell-v3');
    expect(activeStore).toBeDefined();
    expect(activeStore!.has('https://yakieum.example/')).toBe(true);
    expect(activeStore!.has('https://yakieum.example/index.html')).toBe(true);
    expect(activeStore!.has('https://yakieum.example/manifest.webmanifest')).toBe(true);
    expect(activeStore!.has('https://yakieum.example/icons/icon-192.png')).toBe(true);
    expect(activeStore!.has('https://yakieum.example/icons/badge-monochrome.png')).toBe(true);

    const activateWaits: Promise<unknown>[] = [];
    activateHandler!({ waitUntil: (p: Promise<unknown>) => activateWaits.push(p) });
    await Promise.all(activateWaits);

    expect(sw.cacheStores.has('phill-log-app-shell-v0')).toBe(false);
    expect(sw.cacheStores.has('phill-log-app-shell-v1')).toBe(false);
    expect(sw.cacheStores.has('yakieum-app-shell-v0')).toBe(false);
    expect(sw.cacheStores.has('yakieum-app-shell-v1')).toBe(false);
    expect(sw.cacheStores.has('yakieum-app-shell-v2')).toBe(false);
    expect(sw.cacheStores.has('yakieum-app-shell-v3')).toBe(true);
    expect(sw.cacheStores.has('third-party-cache')).toBe(true);
  });

  it('fetch 핸들러는 정적 App Shell·오프라인 SPA 내비게이션을 캐시/폴백하고 /api/* 경로는 캐싱에서 제외한다', async () => {
    const sw = loadServiceWorker();
    const installWaits: Promise<unknown>[] = [];
    sw.listeners.get('install')!({ waitUntil: (p: Promise<unknown>) => installWaits.push(p) });
    await Promise.all(installWaits);

    const fetchHandler = sw.listeners.get('fetch');
    expect(fetchHandler).toBeDefined();

    // 1. /api/* GET 요청 및 비-GET 요청은 respondWith를 호출하지 않아야 한다 (민감정보 캐싱 제외)
    const apiRespond = vi.fn();
    fetchHandler!({
      request: { method: 'GET', url: 'https://yakieum.example/api/v1/profiles', mode: 'cors' },
      respondWith: apiRespond,
    });
    expect(apiRespond).not.toHaveBeenCalled();

    const postRespond = vi.fn();
    fetchHandler!({
      request: { method: 'POST', url: 'https://yakieum.example/assets/app.js', mode: 'cors' },
      respondWith: postRespond,
    });
    expect(postRespond).not.toHaveBeenCalled();

    // 2. /assets/* 정적 번들은 최초 네트워크 응답 후 Cache Storage에 저장되고 이후 캐시 히트된다
    let assetPromise: Promise<ReturnType<typeof createMockResponse>> | undefined;
    fetchHandler!({
      request: { method: 'GET', url: 'https://yakieum.example/assets/index-123.js', mode: 'cors' },
      respondWith: (p: Promise<ReturnType<typeof createMockResponse>>) => {
        assetPromise = p;
      },
    });
    const firstAsset = await assetPromise!;
    expect(firstAsset.body).toBe('network:https://yakieum.example/assets/index-123.js');
    expect(sw.cacheStores.get('yakieum-app-shell-v3')!.has('https://yakieum.example/assets/index-123.js')).toBe(true);

    sw.fetchMock.mockRejectedValueOnce(new Error('Offline'));
    let cachedAssetPromise: Promise<ReturnType<typeof createMockResponse>> | undefined;
    fetchHandler!({
      request: { method: 'GET', url: 'https://yakieum.example/assets/index-123.js', mode: 'cors' },
      respondWith: (p: Promise<ReturnType<typeof createMockResponse>>) => {
        cachedAssetPromise = p;
      },
    });
    const secondAsset = await cachedAssetPromise!;
    expect(secondAsset.body).toBe('network:https://yakieum.example/assets/index-123.js');

    // 3. 오프라인 상태 SPA 내비게이션(/medications)은 캐시된 /index.html로 폴백된다
    sw.fetchMock.mockRejectedValueOnce(new Error('Offline'));
    let navPromise: Promise<ReturnType<typeof createMockResponse>> | undefined;
    fetchHandler!({
      request: { method: 'GET', url: 'https://yakieum.example/medications', mode: 'navigate' },
      respondWith: (p: Promise<ReturnType<typeof createMockResponse>>) => {
        navPromise = p;
      },
    });
    const navFallback = await navPromise!;
    expect(navFallback.body).toBe('cached:/index.html');
    expect(sw.fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: 'https://yakieum.example/medications' }),
      { cache: 'no-cache' },
    );
  });

  it('/version.json·/sw.js는 캐싱에서 제외하고, 비-해시 자산(/icons/*, /manifest.webmanifest)은 Stale-While-Revalidate로 백그라운드 갱신하며 YAKIEUM_SKIP_WAITING 메시지를 처리한다', async () => {
    const sw = loadServiceWorker();
    const installWaits: Promise<unknown>[] = [];
    sw.listeners.get('install')!({ waitUntil: (p: Promise<unknown>) => installWaits.push(p) });
    await Promise.all(installWaits);

    const fetchHandler = sw.listeners.get('fetch')!;
    const messageHandler = sw.listeners.get('message');
    expect(messageHandler).toBeDefined();

    // 1. /version.json 및 /sw.js는 Network-Only (respondWith 미호출)
    const versionRespond = vi.fn();
    fetchHandler({
      request: { method: 'GET', url: 'https://yakieum.example/version.json?t=123', mode: 'cors' },
      respondWith: versionRespond,
    });
    expect(versionRespond).not.toHaveBeenCalled();

    const swRespond = vi.fn();
    fetchHandler({
      request: { method: 'GET', url: 'https://yakieum.example/sw.js', mode: 'same-origin' },
      respondWith: swRespond,
    });
    expect(swRespond).not.toHaveBeenCalled();

    // 2. /icons/icon-192.png (비-해시 자산) -> 즉시 캐시 응답 + 백그라운드 no-cache 갱신
    sw.fetchMock.mockResolvedValueOnce(createMockResponse('network:fresh-icon'));
    let iconPromise: Promise<ReturnType<typeof createMockResponse>> | undefined;
    const bgWaits: Promise<unknown>[] = [];
    fetchHandler({
      request: { method: 'GET', url: 'https://yakieum.example/icons/icon-192.png', mode: 'no-cors' },
      respondWith: (p: Promise<ReturnType<typeof createMockResponse>>) => {
        iconPromise = p;
      },
      waitUntil: (p: Promise<unknown>) => bgWaits.push(p),
    });

    const immediateIcon = await iconPromise!;
    expect(immediateIcon.body).toBe('cached:/icons/icon-192.png');
    await Promise.all(bgWaits);
    expect(sw.fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://yakieum.example/icons/icon-192.png' }),
      { cache: 'no-cache' },
    );
    expect(
      sw.cacheStores.get('yakieum-app-shell-v3')!.get('https://yakieum.example/icons/icon-192.png')
        ?.body,
    ).toBe('network:fresh-icon');

    // 3. YAKIEUM_SKIP_WAITING 메시지 수신 시 skipWaiting 호출
    sw.skipWaiting.mockClear();
    messageHandler!({ data: { type: 'YAKIEUM_SKIP_WAITING' } });
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);
  });
});
