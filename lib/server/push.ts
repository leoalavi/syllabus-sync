import webpush from 'web-push';
import { logger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAllowedPushEndpoint } from '@/lib/security/push-endpoint';

export type PushNotificationPayload = {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: Record<string, unknown>;
  ttlSeconds?: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
};

type StoredPushSubscription = {
  id: string;
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
  failure_count: number | null;
};

type PushSendSummary = {
  subscriptionCount: number;
  sentCount: number;
  invalidSubscriptionsRemoved: number;
};

let vapidConfigured = false;

/** Consecutive failed sends after which a subscription is removed. */
export const MAX_CONSECUTIVE_FAILURES = 10;

function getPushConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = process.env.VAPID_SUBJECT?.trim() ?? '';

  return {
    publicKey,
    privateKey,
    subject,
    configured: Boolean(publicKey && privateKey && subject),
  };
}

function ensurePushConfigured(): boolean {
  if (vapidConfigured) {
    return true;
  }

  const config = getPushConfig();
  if (!config.configured) {
    return false;
  }

  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  vapidConfigured = true;
  return true;
}

export function isWebPushConfigured(): boolean {
  return getPushConfig().configured;
}

export async function sendPushNotificationToUser(
  userId: string,
  payload: PushNotificationPayload,
): Promise<PushSendSummary> {
  const admin = createAdminClient();
  if (!admin || !ensurePushConfigured()) {
    return {
      subscriptionCount: 0,
      sentCount: 0,
      invalidSubscriptionsRemoved: 0,
    };
  }

  const { data: subscriptions, error } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh_key, auth_key, failure_count')
    .eq('user_id', userId);

  if (error) {
    logger.error('Failed to load push subscriptions', error);
    return {
      subscriptionCount: 0,
      sentCount: 0,
      invalidSubscriptionsRemoved: 0,
    };
  }

  const activeSubscriptions = (subscriptions ?? []) as StoredPushSubscription[];
  if (activeSubscriptions.length === 0) {
    return {
      subscriptionCount: 0,
      sentCount: 0,
      invalidSubscriptionsRemoved: 0,
    };
  }

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: payload.icon ?? '/icons/icon-192.png',
    badge: payload.badge ?? '/icons/icon-192.png',
    tag: payload.tag,
    data: {
      ...(payload.data ?? {}),
      url: payload.url ?? '/',
    },
  });

  let sentCount = 0;
  let invalidSubscriptionsRemoved = 0;

  await Promise.all(
    activeSubscriptions.map(async (subscription) => {
      try {
        // Older records may predate the API validation. Never send to an untrusted host.
        if (!isAllowedPushEndpoint(subscription.endpoint)) {
          logger.warn('Skipping unsupported push subscription endpoint');
          return;
        }
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh_key,
              auth: subscription.auth_key,
            },
          },
          serializedPayload,
          {
            TTL: payload.ttlSeconds ?? 3600,
            urgency: payload.urgency ?? 'high',
            contentEncoding: 'aes128gcm',
          },
        );

        sentCount += 1;

        const now = new Date().toISOString();
        await admin
          .from('push_subscriptions')
          .update({
            updated_at: now,
            last_success_at: now,
            failure_count: 0,
          })
          .eq('id', subscription.id);
      } catch (error) {
        const pushError = error as { statusCode?: number };
        const now = new Date().toISOString();

        if (pushError.statusCode === 404 || pushError.statusCode === 410) {
          invalidSubscriptionsRemoved += 1;
          await admin.from('push_subscriptions').delete().eq('id', subscription.id);
          return;
        }

        const failures = (subscription.failure_count ?? 0) + 1;
        if (failures >= MAX_CONSECUTIVE_FAILURES) {
          // A subscription that keeps failing (for example one created with an
          // older VAPID key, which push services reject with 401/403 rather
          // than 404/410) is pruned. 401/403 alone are NOT treated as
          // permanent: a misconfigured key on our side would otherwise wipe
          // every subscription at once. The browser re-registers on its next
          // app load (notificationPreferencesStore.initialize).
          invalidSubscriptionsRemoved += 1;
          await admin.from('push_subscriptions').delete().eq('id', subscription.id);
          logger.error('Removed push subscription after repeated failures', error);
          return;
        }

        await admin
          .from('push_subscriptions')
          .update({
            updated_at: now,
            last_failure_at: now,
            // Consecutive failures; reset to 0 on the next success.
            failure_count: failures,
          })
          .eq('id', subscription.id);

        logger.error('Failed to send push notification', error);
      }
    }),
  );

  return {
    subscriptionCount: activeSubscriptions.length,
    sentCount,
    invalidSubscriptionsRemoved,
  };
}
