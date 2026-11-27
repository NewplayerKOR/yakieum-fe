import { EXTENDED_API_TIMEOUT_MS, apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { PageResponse } from '@/types/api';

export interface PushSubscriptionRequest {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
}

export interface PushSubscriptionResponse {
  subscriptionId: number;
  endpoint: string;
  active: boolean;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStartTime: string | null;
  quietEndTime: string | null;
  receiveIntakeReminder: boolean;
  receiveMissedAlert: boolean;
  receiveCaregiverTakenAlert: boolean;
  receiveLowStockAlert: boolean;
  timezone: string;
}

export interface UpdateNotificationPreferencesRequest {
  pushEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietStartTime?: string | null;
  quietEndTime?: string | null;
  receiveIntakeReminder?: boolean;
  receiveMissedAlert?: boolean;
  receiveCaregiverTakenAlert?: boolean;
  receiveLowStockAlert?: boolean;
}

export type InAppNotificationType =
  | 'INTAKE_REMINDER'
  | 'INTAKE_SNOOZE_REMINDER'
  | 'CAREGIVER_MISSED_ALERT'
  | 'CAREGIVER_TAKEN_ALERT'
  | 'LOW_STOCK_ALERT'
  | 'TEST_NOTIFICATION'
  | (string & {});

export interface InAppNotificationPayload {
  type?: InAppNotificationType | null;
  profileId?: number | null;
  intakeLogId?: number | null;
  intakeLogIds?: number[] | null;
  count?: number | null;
  groupName?: string | null;
  checkedByUserName?: string | null;
  snoozeCount?: number | null;
  medicationId?: number | null;
  daysRemaining?: number | null;
}

export interface InAppNotificationItem {
  notificationId: number;
  profileId: number | null;
  notificationType: InAppNotificationType;
  title: string;
  body: string;
  url: string | null;
  payload: InAppNotificationPayload | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface InAppNotificationListResponse {
  unreadCount: number;
  notifications: PageResponse<InAppNotificationItem>;
}

export interface ReadNotificationResponse {
  notificationId: number;
  read: boolean;
  readAt: string | null;
}

export interface ReadAllNotificationsResponse {
  updatedCount: number;
}

export interface NotificationTestResponse {
  vapidEnabled: boolean;
  pushEnabled: boolean;
  quietHoursActive: boolean;
  activeSubscriptionCount: number;
  sentCount: number;
  failedCount: number;
  goneCount: number;
}

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  INTAKE_REMINDER: '복약 알림',
  INTAKE_SNOOZE_REMINDER: '다시 알림',
  CAREGIVER_MISSED_ALERT: '미복용 케어',
  CAREGIVER_TAKEN_ALERT: '가족 복약 완료',
  LOW_STOCK_ALERT: '소진 임박',
  TEST_NOTIFICATION: '테스트 알림',
};

/** 알림 메타·페이로드에서 동일 오리진 안전 이동 경로를 생성한다 */
export function buildNotificationTargetPath(input: {
  url?: string | null;
  notificationType?: string | null;
  profileId?: number | null;
  payload?: InAppNotificationPayload | null;
}): string {
  const payload = input.payload ?? null;
  const type = payload?.type ?? input.notificationType ?? null;
  const profileId = payload?.profileId ?? input.profileId ?? null;

  let basePath = input.url?.trim() || '';
  if (!basePath) {
    if (type === 'TEST_NOTIFICATION') {
      basePath = '/settings?tab=notifications';
    } else if (type === 'LOW_STOCK_ALERT') {
      basePath = profileId ? `/profiles/${profileId}/medications` : '/medications';
    } else if (profileId) {
      basePath = `/profiles/${profileId}/intake-logs`;
    } else {
      basePath = '/';
    }
  }

  // 외부 오리진 URL 차단 (동일 오리진 상대 경로만 허용)
  try {
    const parsed = new URL(basePath, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/';
    }
    if (payload?.intakeLogId && !parsed.searchParams.has('intakeLogId')) {
      parsed.searchParams.set('intakeLogId', String(payload.intakeLogId));
    }
    if (
      Array.isArray(payload?.intakeLogIds) &&
      payload.intakeLogIds.length >= 2 &&
      !parsed.searchParams.has('intakeLogIds')
    ) {
      parsed.searchParams.set('intakeLogIds', payload.intakeLogIds.join(','));
    }
    if (payload?.groupName?.trim() && !parsed.searchParams.has('groupName')) {
      parsed.searchParams.set('groupName', payload.groupName.trim());
    }
    if (type && !parsed.searchParams.has('notificationType')) {
      parsed.searchParams.set('notificationType', type);
    }
    if (payload?.checkedByUserName?.trim() && !parsed.searchParams.has('checkedByUserName')) {
      parsed.searchParams.set('checkedByUserName', payload.checkedByUserName.trim());
    }
    if (payload?.medicationId && !parsed.searchParams.has('medicationId')) {
      parsed.searchParams.set('medicationId', String(payload.medicationId));
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return '/';
  }
}

export function registerPushSubscription(
  payload: PushSubscriptionRequest,
): Promise<PushSubscriptionResponse> {
  return apiPost<PushSubscriptionResponse, PushSubscriptionRequest>(
    '/v1/notifications/subscriptions',
    payload,
  );
}

export function deletePushSubscription(endpoint: string): Promise<null> {
  return apiDelete<null>('/v1/notifications/subscriptions', {
    data: { endpoint },
  });
}

export function getNotificationPreferences(): Promise<NotificationPreferences> {
  return apiGet<NotificationPreferences>('/v1/notifications/preferences');
}

export function updateNotificationPreferences(
  payload: UpdateNotificationPreferencesRequest,
): Promise<NotificationPreferences> {
  return apiPatch<NotificationPreferences, UpdateNotificationPreferencesRequest>(
    '/v1/notifications/preferences',
    payload,
  );
}

export function getNotifications(params?: {
  unreadOnly?: boolean;
  page?: number;
  size?: number;
}): Promise<InAppNotificationListResponse> {
  return apiGet<InAppNotificationListResponse>('/v1/notifications', {
    params: {
      unreadOnly: params?.unreadOnly ?? false,
      page: params?.page ?? 0,
      size: params?.size ?? 20,
    },
  });
}

export function markNotificationAsRead(
  notificationId: number,
): Promise<ReadNotificationResponse> {
  return apiPatch<ReadNotificationResponse>(`/v1/notifications/${notificationId}/read`);
}

export function markAllNotificationsAsRead(): Promise<ReadAllNotificationsResponse> {
  return apiPatch<ReadAllNotificationsResponse>('/v1/notifications/read-all');
}

export function sendTestNotification(): Promise<NotificationTestResponse> {
  return apiPost<NotificationTestResponse>('/v1/notifications/test', undefined, {
    timeout: EXTENDED_API_TIMEOUT_MS,
  });
}
