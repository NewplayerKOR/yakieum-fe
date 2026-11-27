import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as notificationService from '@/services/notification.service';
import type { NotificationPreferences } from '@/services/notification.service';
import { NotificationPreferencesCard } from './NotificationPreferencesCard';

const INITIAL_PREFS: NotificationPreferences = {
  pushEnabled: true,
  quietHoursEnabled: false,
  quietStartTime: '22:00:00',
  quietEndTime: '07:00:00',
  receiveIntakeReminder: true,
  receiveMissedAlert: true,
  receiveCaregiverTakenAlert: true,
  receiveLowStockAlert: true,
  timezone: 'Asia/Seoul',
};

function renderPreferencesCard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <NotificationPreferencesCard />
      </QueryClientProvider>,
    ),
  };
}

describe('NotificationPreferencesCard 알림 세부 설정 낙관적 UI 및 롤백', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('알림 세부 설정 저장 시 서버 응답 전 0ms 캐시에 즉시 반영되고, 서버 500 실패 시 이전 설정으로 롤백된다', async () => {
    vi.spyOn(notificationService, 'getNotificationPreferences').mockResolvedValue(INITIAL_PREFS);

    let rejectUpdate: (reason?: unknown) => void = () => {};
    vi.spyOn(notificationService, 'updateNotificationPreferences').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectUpdate = reject;
        }),
    );

    const { queryClient } = renderPreferencesCard();

    const lowStockCheckbox = (await screen.findByLabelText(
      /약물 소진 임박 알림/,
    )) as HTMLInputElement;
    expect(lowStockCheckbox.checked).toBe(true);

    fireEvent.click(lowStockCheckbox);
    expect(lowStockCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '알림 세부 설정 저장' }));

    // 서버 응답 전(0ms): 캐시 데이터가 낙관적으로 false로 반영됨
    await waitFor(() => {
      const cached = queryClient.getQueryData<NotificationPreferences>([
        'notifications',
        'preferences',
      ]);
      expect(cached?.receiveLowStockAlert).toBe(false);
    });

    // 서버 500 오류 시 캐시 롤백 및 오류 알림 표시
    rejectUpdate(new Error('설정 저장 500 오류'));

    expect(await screen.findByRole('alert')).toHaveTextContent('설정 저장 500 오류');
    await waitFor(() => {
      const cached = queryClient.getQueryData<NotificationPreferences>([
        'notifications',
        'preferences',
      ]);
      expect(cached?.receiveLowStockAlert).toBe(true);
    });
  });
});
