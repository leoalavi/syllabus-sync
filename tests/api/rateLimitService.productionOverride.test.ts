import { describe, it, expect, vi, afterEach } from 'vitest';

function snapshotEnv(): NodeJS.ProcessEnv {
  return { ...process.env };
}

function restoreEnv(snapshot: NodeJS.ProcessEnv): void {
  for (const key of Object.keys(process.env)) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete process.env[key];
  }
  Object.assign(process.env, snapshot);
}

function unsetDistributedStoreEnv(): void {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
}

const envBefore = snapshotEnv();

afterEach(() => {
  restoreEnv(envBefore);
  vi.resetModules();
  vi.clearAllMocks();
});

describe('rateLimitService production memory override', () => {
  it.each([
    ['Cloudflare', { DEPLOYMENT_PLATFORM: 'cloudflare', DEPLOYMENT_ENV: 'production' }],
    ['Vercel rollback', { VERCEL: '1', VERCEL_ENV: 'production' }],
  ])(
    'blocks fail-closed limiters in %s production when no distributed store is configured',
    async (_platform, productionEnv) => {
      Object.assign(process.env, productionEnv);
      unsetDistributedStoreEnv();
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete process.env.ALLOW_MEMORY_RATE_LIMIT;

      vi.doMock('@/lib/logger', () => ({
        logger: {
          info: vi.fn(),
          warn: vi.fn(),
          error: vi.fn(),
        },
      }));

      const { checkRateLimit } = await import('@/lib/services/rateLimitService');
      const result = await checkRateLimit('127.0.0.1', {
        prefix: 'login',
        windowMs: 60_000,
        maxRequests: 10,
        failClosed: true,
      });

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.resetIn).toBe(60);
    },
  );

  it('allows fail-closed limiters in production when ALLOW_MEMORY_RATE_LIMIT=true (demo override)', async () => {
    process.env.DEPLOYMENT_PLATFORM = 'cloudflare';
    process.env.DEPLOYMENT_ENV = 'production';
    process.env.ALLOW_MEMORY_RATE_LIMIT = 'true';
    unsetDistributedStoreEnv();

    vi.doMock('@/lib/logger', () => ({
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
    }));

    const { checkRateLimit } = await import('@/lib/services/rateLimitService');
    const result = await checkRateLimit('127.0.0.1', {
      prefix: 'login',
      windowMs: 60_000,
      maxRequests: 10,
      failClosed: true,
    });

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(9);
    expect(result.limit).toBe(10);
  });
});
