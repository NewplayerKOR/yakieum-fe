import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type ListenerFn = (event: unknown) => void;

function loadServiceWorker() {
  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const code = fs.readFileSync(swPath, 'utf8');

  const listeners = new Map<string, ListenerFn>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const navigateMock = vi.fn().mockImplementation(async (nextUrl: string) => ({
    url: nextUrl,
    focus: vi.fn().mockResolvedValue(undefined),
  }));
  const focusMock = vi.fn().mockResolvedValue(undefined);
  const matchAllMock = vi.fn().mockResolvedValue([]);
  const openWindowMock = vi.fn().mockResolvedValue(undefined);

  const mockSelf = {
    location: { origin: 'https://phillog.example' },
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn().mockResolvedValue(undefined),
      matchAll: matchAllMock,
      openWindow: openWindowMock,
    },
    registration: {
      showNotification,
    },
    addEventListener(type: string, handler: ListenerFn) {
      listeners.set(type, handler);
    },
  };

  vm.runInNewContext(code, {
    self: mockSelf,
    URL,
  });

  return {
    listeners,
    showNotification,
    matchAllMock,
    openWindowMock,
    navigateMock,
    focusMock,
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
        url: 'https://phillog.example/',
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
      'https://phillog.example/profiles/12/intake-logs?intakeLogId=1002&notificationType=INTAKE_SNOOZE_REMINDER',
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
      'https://phillog.example/profiles/15/intake-logs?intakeLogId=1099&notificationType=CAREGIVER_MISSED_ALERT',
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
});
