/**
 * Push reminder reliability:
 * - each cron run looks back a few minutes, so a late scheduled run does not
 *   leave a gap in which reminders are never sent;
 * - the VAPID public key can be recovered from the existing private key, so
 *   the key pair (and existing subscriptions) never needs rotating.
 */
import webpush from 'web-push';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { derivePublicKey } from '../../scripts/derive-vapid-public-key.mjs';

const originalEnv = { ...process.env };

describe('VAPID public key derivation', () => {
  it('recomputes the same public key that web-push generated with the private key', () => {
    for (let i = 0; i < 5; i += 1) {
      const pair = webpush.generateVAPIDKeys();
      expect(derivePublicKey(pair.privateKey)).toBe(pair.publicKey);
    }
  });

  it('rejects values that are not a 32-byte private key', () => {
    expect(() => derivePublicKey('too-short')).toThrow(/32-byte/);
  });
});

describe('push-reminders cron window', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv, CRON_SECRET: 'secret-value' };
  });

  it('queries deadlines from (now - catch-up + timing) so a late run leaves no gap', async () => {
    vi.useFakeTimers();
    const now = new Date('2027-03-01T10:00:00.000Z');
    vi.setSystemTime(now);

    const gteCalls: Array<[string, string]> = [];
    const deadlineQuery: Record<string, unknown> = {};
    Object.assign(deadlineQuery, {
      select: () => deadlineQuery,
      eq: () => deadlineQuery,
      gte: (column: string, value: string) => {
        gteCalls.push([column, value]);
        return deadlineQuery;
      },
      lt: async () => ({ data: [], error: null }),
    });
    const prefs = [
      {
        user_id: 'u1',
        notifications_enabled: true,
        push_notifications: true,
        deadline_notifications_enabled: true,
        event_notifications_enabled: false,
        deadline_reminder_timing_minutes: 60,
        event_reminder_timing_minutes: null,
      },
    ];
    const prefsQuery = {
      select: () => prefsQuery,
      eq: () => prefsQuery,
      limit: async () => ({ data: prefs, error: null }),
    };

    vi.doMock('@/lib/supabase/admin', () => ({
      createAdminClient: () => ({
        from: (table: string) => (table === 'user_preferences' ? prefsQuery : deadlineQuery),
      }),
    }));
    vi.doMock('@/lib/server/push', () => ({
      sendPushNotificationToUser: vi.fn(),
      isWebPushConfigured: () => true,
    }));
    vi.doMock('@/lib/logger', () => ({
      logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    }));

    const { GET } = await import('@/app/api/cron/push-reminders/route');
    const response = await GET(
      new Request('http://localhost/api/cron/push-reminders', {
        headers: { authorization: 'Bearer secret-value' },
      }),
    );
    vi.useRealTimers();

    const body = (await response.json()) as { data: { catchUpMinutes: number } };
    expect(response.status).toBe(200);
    expect(body.data.catchUpMinutes).toBe(5);
    // now - 5 min + 60 min timing = 10:55
    expect(gteCalls).toEqual([['due_date', '2027-03-01T10:55:00.000Z']]);
  });
});

describe('push send failure accounting', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
      VAPID_SUBJECT: 'mailto:test@example.com',
    };
  });

  it('increments failure_count on a transient failure instead of pinning it to 1', async () => {
    const updates: Array<Record<string, unknown>> = [];
    const subscriptions = [
      {
        id: 's1',
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        p256dh_key: 'k',
        auth_key: 'a',
        failure_count: 2,
      },
    ];
    const table = {
      select: () => table,
      eq: async () => ({ data: subscriptions, error: null }),
      update: (values: Record<string, unknown>) => {
        updates.push(values);
        return { eq: async () => ({ error: null }) };
      },
      delete: () => ({ eq: async () => ({ error: null }) }),
    };
    vi.doMock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => table }) }));
    vi.doMock('@/lib/logger', () => ({
      logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    }));
    vi.doMock('web-push', () => ({
      default: {
        setVapidDetails: vi.fn(),
        sendNotification: vi.fn(async () => {
          throw Object.assign(new Error('server error'), { statusCode: 500 });
        }),
      },
    }));

    vi.doUnmock('@/lib/server/push');
    const { sendPushNotificationToUser } = await import('@/lib/server/push');
    const result = await sendPushNotificationToUser('u1', { title: 't', body: 'b' });

    expect(result.sentCount).toBe(0);
    expect(updates).toHaveLength(1);
    expect(updates[0].failure_count).toBe(3);
  });

  it('removes a subscription after 10 consecutive failures instead of retrying forever', async () => {
    const deleted: string[] = [];
    const subscriptions = [
      {
        id: 's9',
        endpoint: 'https://fcm.googleapis.com/fcm/send/old',
        p256dh_key: 'k',
        auth_key: 'a',
        failure_count: 9,
      },
    ];
    const table = {
      select: () => table,
      eq: async () => ({ data: subscriptions, error: null }),
      update: () => ({ eq: async () => ({ error: null }) }),
      delete: () => ({
        eq: async (_c: string, id: string) => {
          deleted.push(id);
          return { error: null };
        },
      }),
    };
    vi.doMock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => table }) }));
    vi.doMock('@/lib/logger', () => ({
      logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    }));
    vi.doMock('web-push', () => ({
      default: {
        setVapidDetails: vi.fn(),
        sendNotification: vi.fn(async () => {
          throw Object.assign(new Error('forbidden'), { statusCode: 403 });
        }),
      },
    }));
    vi.doUnmock('@/lib/server/push');
    const { sendPushNotificationToUser } = await import('@/lib/server/push');
    const result = await sendPushNotificationToUser('u1', { title: 't', body: 'b' });
    expect(deleted).toEqual(['s9']);
    expect(result.invalidSubscriptionsRemoved).toBe(1);
  });
});
