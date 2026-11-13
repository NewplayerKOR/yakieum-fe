import { apiDelete, apiPost } from '@/lib/api-client';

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
