import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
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

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  INTAKE_REMINDER: '복약 알림',
  INTAKE_SNOOZE_REMINDER: '다시 알림',
  CAREGIVER_MISSED_ALERT: '미복용 케어',
  CAREGIVER_TAKEN_ALERT: '가족 복약 완료',
  LOW_STOCK_ALERT: '소진 임박',
};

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
