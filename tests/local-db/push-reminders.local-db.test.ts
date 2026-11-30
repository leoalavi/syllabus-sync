// @vitest-environment node
/**
 * End-to-end check of the push-reminder pipeline against a real (local,
 * isolated) Supabase database: preferences -> deadline window -> atomic
 * delivery claim (UNIQUE reminder_key) -> send -> subscription bookkeeping.
 * Only the outbound HTTPS call to the browser push service is stubbed.
 *
 * Skipped unless LOCAL_SUPABASE_URL and LOCAL_SUPABASE_SERVICE_ROLE_KEY point
 * at a local stack (never production):
 *   set -a; . .audit-2026-11/local-supabase.env; set +a
 *   LOCAL_SUPABASE_URL=$API LOCAL_SUPABASE_SERVICE_ROLE_KEY=$SRV npx vitest run \
 *     --config config/vitest/vitest.config.ts tests/local-db
 */
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const url = process.env.LOCAL_SUPABASE_URL ?? '';
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ?? '';
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && serviceKey.length > 0;

const sendNotification = vi.fn();

describe.skipIf(!isLocal)('push reminders against the local database', () => {
  // Created lazily: describe bodies run during collection even when skipped.
  const admin = isLocal
    ? createClient(url, serviceKey, { auth: { persistSession: false } })
    : (null as unknown as ReturnType<typeof createClient>);
  let userId = '';
  let deadlineId = '';
  let subscriptionId = '';
  const vapid = webpush.generateVAPIDKeys(); // local throwaway pair, never production

  beforeAll(async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
    process.env.CRON_SECRET = 'local-cron-secret';
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = vapid.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
    process.env.VAPID_SUBJECT = 'mailto:local@example.test';
    vi.doMock('web-push', async (importOriginal) => {
      const real = (await importOriginal()) as { default: typeof webpush };
      return { default: { ...real.default, sendNotification } };
    });

    const { data: users } = await admin.auth.admin.listUsers();
    const user = users.users.find((u) => u.email === 'student-a@local.test');
    if (!user) throw new Error('local test user student-a@local.test is missing');
    userId = user.id;

    await admin.from('user_preferences').upsert(
      {
        user_id: userId,
        notifications_enabled: true,
        push_notifications: true,
        deadline_notifications_enabled: true,
        event_notifications_enabled: false,
        deadline_reminder_timing_minutes: 60,
      },
      { onConflict: 'user_id' },
    );

    // Due 63 minutes from now -> inside [now - 5 + 60, now + 10 + 60).
    const due = new Date(Date.now() + 63 * 60 * 1000).toISOString();
    const deadline = await admin
      .from('deadlines')
      .insert({
        user_id: userId,
        title: 'Local push test',
        unit_code: 'TEST1000',
        due_date: due,
        completed: false,
        type: 'Assignment',
      })
      .select('id')
      .single();
    if (deadline.error) throw deadline.error;
    deadlineId = deadline.data.id;

    const sub = await admin
      .from('push_subscriptions')
      .insert({
        user_id: userId,
        endpoint: `https://fcm.googleapis.com/fcm/send/local-test-${Date.now()}`,
        p256dh_key:
          'BOr6CFhTRlTvvTQ2rbSm1EnLVwCrXWd7iMzsfvHvZJ8bF8RNpsZkS6jo9eFUskEWSPbJbm2_9VX4YDcGflXLq9c',
        auth_key: 'xC0uvsuxHjDtsQZeszlHhg',
        failure_count: 0,
      })
      .select('id')
      .single();
    if (sub.error) throw sub.error;
    subscriptionId = sub.data.id;
  });

  afterAll(async () => {
    if (!isLocal) return;
    await admin.from('push_reminder_deliveries').delete().eq('related_id', deadlineId);
    await admin.from('deadlines').delete().eq('id', deadlineId);
    await admin.from('push_subscriptions').delete().eq('id', subscriptionId);
  });

  async function runCron() {
    const { GET } = await import('@/app/api/cron/push-reminders/route');
    const res = await GET(
      new Request('http://localhost/api/cron/push-reminders', {
        headers: { authorization: 'Bearer local-cron-secret' },
      }),
    );
    return { status: res.status, body: (await res.json()) as { data: Record<string, number> } };
  }

  it('rejects an unauthenticated cron call', async () => {
    const { GET } = await import('@/app/api/cron/push-reminders/route');
    const res = await GET(new Request('http://localhost/api/cron/push-reminders'));
    expect(res.status).toBe(401);
  });

  it('releases the claim when delivery fails, so a later run can retry', async () => {
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('503'), { statusCode: 503 }));
    const { status, body } = await runCron();
    expect(status).toBe(200);
    expect(body.data.deliveredReminders).toBe(0);

    const claims = await admin
      .from('push_reminder_deliveries')
      .select('id')
      .eq('related_id', deadlineId);
    expect(claims.data).toHaveLength(0);
    const sub = await admin
      .from('push_subscriptions')
      .select('failure_count')
      .eq('id', subscriptionId)
      .single();
    expect(sub.data?.failure_count).toBe(1);
  });

  it('delivers once, records success, and never sends the same reminder twice', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 });
    const first = await runCron();
    expect(first.body.data.deliveredReminders).toBe(1);

    const second = await runCron(); // overlapping window, same reminder
    expect(second.body.data.deliveredReminders).toBe(0);
    expect(sendNotification).toHaveBeenCalledTimes(2); // 1 failed attempt + 1 success

    const claims = await admin
      .from('push_reminder_deliveries')
      .select('reminder_key')
      .eq('related_id', deadlineId);
    expect(claims.data).toEqual([{ reminder_key: `deadline:${deadlineId}:60` }]);
    const sub = await admin
      .from('push_subscriptions')
      .select('failure_count, last_success_at')
      .eq('id', subscriptionId)
      .single();
    expect(sub.data?.failure_count).toBe(0);
    expect(sub.data?.last_success_at).not.toBeNull();
  });

  it('removes a subscription the push service reports as gone (410)', async () => {
    await admin.from('push_reminder_deliveries').delete().eq('related_id', deadlineId);
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
    const { body } = await runCron();
    expect(body.data.removedInvalidSubscriptionCount).toBe(1);
    const sub = await admin.from('push_subscriptions').select('id').eq('id', subscriptionId);
    expect(sub.data).toHaveLength(0);
  });
});
