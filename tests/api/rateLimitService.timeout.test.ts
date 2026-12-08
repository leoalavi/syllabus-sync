import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('refuses a sign-in instead of hanging when the database never answers', async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abcdefghijklmnopqrst.supabase.co');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', ['sb', 'secret', 'test'].join('_'));
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error('timed out')), 10);
    return controller.signal;
  });
  const hang = vi.fn(
    (_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      }),
  );
  vi.stubGlobal('fetch', hang);

  const { checkRateLimit } = await import('@/lib/services/rateLimitService');
  const result = await checkRateLimit('127.0.0.1', {
    prefix: 'login',
    windowMs: 60_000,
    maxRequests: 10,
    failClosed: true,
  });

  expect(timeout).toHaveBeenCalledWith(5_000);
  expect(String(hang.mock.calls[0]?.[0])).toContain('/rpc/ratelimit_increment');
  expect(result.allowed).toBe(false);
});
