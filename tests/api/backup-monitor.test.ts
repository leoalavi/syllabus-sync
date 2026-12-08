import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendEmail = vi.fn(async (_message: { to: string; subject: string; content: string }) => ({
  success: true,
}));
vi.mock('@/lib/services/emailService', () => ({ sendEmail }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
let admin: unknown;
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }));

const { checkBackup, recordBackup } = await import('@/lib/server/backup-monitor');
const { POST } = await import('@/app/api/cron/backup-heartbeat/route');

const NOW = Date.parse('2026-12-10T03:30:00Z');
const hoursAgo = (n: number) => new Date(NOW - n * 3_600_000).toISOString();

function store(rows: Record<string, unknown> = {}, broken = false) {
  const error = broken ? { message: 'down' } : null;
  return {
    rows,
    from: () => ({
      select: () => ({
        eq: (_c: string, key: string) => ({
          maybeSingle: async () => ({ data: key in rows ? { value: rows[key] } : null, error }),
        }),
      }),
      upsert: async (row: { key: string; value: string }) => {
        if (!broken) rows[row.key] = row.value;
        return { error };
      },
    }),
  };
}
const check = (s: ReturnType<typeof store>) => checkBackup(s as never, NOW);

beforeEach(() => vi.stubEnv('BACKUP_HEARTBEAT_SECRET', 'test-secret'));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('missed backup alert', () => {
  it('is off until set up', async () => {
    vi.stubEnv('BACKUP_HEARTBEAT_SECRET', '');
    expect(await check(store())).toBe('off');
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it('is quiet after a normal night', async () => {
    const s = store({ backup_last_success: hoursAgo(11) });
    expect(await check(s)).toBe('ok');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(s.rows.backup_last_check).toBe(new Date(NOW).toISOString());
  });
  it.each([
    ['a skipped night', { backup_last_success: hoursAgo(35) }],
    ['no backup ever', {}],
    ['an unreadable date', { backup_last_success: 'soon' }],
  ])('emails after %s', async (_name, rows) => {
    expect(await check(store(rows))).toBe('alerted');
    expect(sendEmail).toHaveBeenCalledOnce();
  });
  it('emails when the database cannot be read', async () => {
    expect(await check(store({}, true))).toBe('alerted');
  });
  it('tells the backup when the daily check has stopped', async () => {
    expect(await recordBackup(store({ backup_last_check: hoursAgo(50) }) as never, NOW)).toBe(
      false,
    );
    expect(await recordBackup(store({ backup_last_check: hoursAgo(13) }) as never, NOW)).toBe(true);
    expect(await recordBackup(store() as never, NOW)).toBe(true);
  });
});

describe('heartbeat endpoint', () => {
  const call = (token?: string) =>
    POST(
      new Request('https://x.test/api/cron/backup-heartbeat', {
        method: 'POST',
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }) as never,
    );
  it('refuses a missing or wrong key, and everyone before setup', async () => {
    admin = store();
    expect((await call()).status).toBe(401);
    expect((await call('wrong')).status).toBe(401);
    vi.stubEnv('BACKUP_HEARTBEAT_SECRET', '');
    expect((await call('')).status).toBe(401);
  });
  it('records a finished backup', async () => {
    const s = store();
    admin = s;
    expect((await call('test-secret')).status).toBe(200);
    expect(s.rows.backup_last_success).toBeTruthy();
  });
});
