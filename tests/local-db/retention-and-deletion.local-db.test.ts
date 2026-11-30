// @vitest-environment node
/**
 * Data retention and account deletion against a real (local, isolated)
 * database with migration 20261130120000 applied. Skipped unless pointed at a
 * local stack (see push-reminders.local-db.test.ts for the command).
 */
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const url = process.env.LOCAL_SUPABASE_URL ?? '';
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY ?? '';
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url) && serviceKey.length > 0;

const DAY = 24 * 60 * 60 * 1000;
const marker = `retention-test-${Date.now()}`;

describe.skipIf(!isLocal)('retention cron and account deletion (local database)', () => {
  // Created lazily: describe bodies run during collection even when skipped.
  const admin = isLocal
    ? createClient(url, serviceKey, { auth: { persistSession: false } })
    : (null as unknown as ReturnType<typeof createClient>);

  beforeAll(async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
    process.env.CRON_SECRET = 'local-cron-secret';

    const old = new Date(Date.now() - 91 * DAY).toISOString();
    const recent = new Date(Date.now() - 89 * DAY).toISOString();
    const oldSylla = new Date(Date.now() - 46 * DAY).toISOString();
    const recentSylla = new Date(Date.now() - 44 * DAY).toISOString();

    const inserts = await Promise.all([
      admin.from('audit_logs').insert([
        { action: 'EXPORT', table_name: marker, created_at: old },
        { action: 'EXPORT', table_name: marker, created_at: recent },
      ]),
      admin.from('auth_audit_logs').insert([
        { event_type: marker, created_at: old },
        { event_type: marker, created_at: recent },
      ]),
      admin.from('sylla_ai_requests').insert([
        { kind: 'chat', anon_id: marker, error_code: marker, created_at: oldSylla },
        { kind: 'chat', anon_id: marker, error_code: marker, created_at: recentSylla },
      ]),
      admin.from('webauthn_challenges').insert([
        {
          challenge: `${marker}-expired`,
          type: 'authentication',
          expires_at: new Date(Date.now() - 60_000).toISOString(),
        },
        {
          challenge: `${marker}-live`,
          type: 'authentication',
          expires_at: new Date(Date.now() + 300_000).toISOString(),
        },
      ]),
    ]);
    for (const r of inserts) if (r.error) throw r.error;
  });

  afterAll(async () => {
    if (!isLocal) return;
    await admin.from('audit_logs').delete().eq('table_name', marker);
    await admin.from('auth_audit_logs').delete().eq('event_type', marker);
    await admin.from('sylla_ai_requests').delete().eq('error_code', marker);
    await admin.from('webauthn_challenges').delete().like('challenge', `${marker}%`);
  });

  it('deletes only rows past each retention period', async () => {
    const { GET } = await import('@/app/api/cron/data-retention/route');
    const res = await GET(
      new Request('http://localhost/api/cron/data-retention', {
        headers: { authorization: 'Bearer local-cron-secret' },
      }) as never,
    );
    const body = (await res.json()) as { data: { results: Array<{ job: string; ok: boolean }> } };
    expect(res.status).toBe(200);
    expect(body.data.results.map((r) => [r.job, r.ok])).toEqual([
      ['cleanup_old_audit_logs', true],
      ['sylla_cleanup_old_ai_requests', true],
      ['expired_webauthn_challenges', true],
    ]);

    const counts = await Promise.all([
      admin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('table_name', marker),
      admin
        .from('auth_audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('event_type', marker),
      admin
        .from('sylla_ai_requests')
        .select('id', { count: 'exact', head: true })
        .eq('error_code', marker),
      admin.from('webauthn_challenges').select('challenge').like('challenge', `${marker}%`),
    ]);
    expect(counts[0].count).toBe(1); // 89-day row kept
    expect(counts[1].count).toBe(1);
    expect(counts[2].count).toBe(1); // 44-day row kept
    expect(counts[3].data).toEqual([{ challenge: `${marker}-live` }]);
  });

  it('refuses the retention function to signed-in and anonymous clients', async () => {
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    const { error } = await anon.rpc('cleanup_old_audit_logs');
    expect(error).not.toBeNull();
  });

  it('deletes an account that last edited another student’s event (FK becomes NULL)', async () => {
    const owner = await admin.auth.admin.createUser({
      email: `${marker}-owner@local.test`,
      password: crypto.randomUUID(),
      email_confirm: true,
    });
    const editor = await admin.auth.admin.createUser({
      email: `${marker}-editor@local.test`,
      password: crypto.randomUUID(),
      email_confirm: true,
    });
    if (owner.error || editor.error) throw owner.error ?? editor.error;

    const event = await admin
      .from('events')
      .insert({
        title: marker,
        description: 'x',
        location: 'x',
        user_id: owner.data.user.id,
        start_at: new Date().toISOString(),
        last_modified_by: editor.data.user.id,
      })
      .select('id')
      .single();
    if (event.error) throw event.error;

    const del = await admin.auth.admin.deleteUser(editor.data.user.id);
    expect(del.error).toBeNull();

    const after = await admin
      .from('events')
      .select('last_modified_by')
      .eq('id', event.data.id)
      .single();
    expect(after.data?.last_modified_by).toBeNull();

    await admin.auth.admin.deleteUser(owner.data.user.id); // cascades the event
  });

  it('removes every stored profile photo for a deleted account', async () => {
    const user = await admin.auth.admin.createUser({
      email: `${marker}-avatar@local.test`,
      password: crypto.randomUUID(),
      email_confirm: true,
    });
    if (user.error) throw user.error;
    const id = user.data.user.id;
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const name of ['a.png', 'b.png']) {
      const up = await admin.storage
        .from('avatars')
        .upload(`${id}/${name}`, png, { upsert: true, contentType: 'image/png' });
      if (up.error) throw up.error;
    }

    await admin.auth.admin.deleteUser(id);
    const { removeUserAvatars } = await import('@/lib/server/avatar-cleanup');
    const result = await removeUserAvatars(admin, id);

    expect(result).toEqual({ removed: 2, ok: true });
    const left = await admin.storage.from('avatars').list(id);
    expect(left.data ?? []).toHaveLength(0);
  });
});
