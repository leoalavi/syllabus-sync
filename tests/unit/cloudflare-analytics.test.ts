import { afterEach, describe, expect, it, vi } from 'vitest';
import { cfWebAnalyticsToken, isAnalyticsExcludedPath } from '@/lib/analytics/cloudflare';
import { buildNonceCSP } from '@/lib/security/csp';

describe('Cloudflare Web Analytics', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is off unless a valid site token is configured', () => {
    expect(cfWebAnalyticsToken(undefined)).toBeNull();
    expect(cfWebAnalyticsToken('')).toBeNull();
    expect(cfWebAnalyticsToken('not-a-token')).toBeNull();
    expect(cfWebAnalyticsToken('0123456789abcdef0123456789ABCDEF')).toBe(
      '0123456789abcdef0123456789ABCDEF',
    );
  });

  it('never loads on pages whose URLs can carry one-time codes', () => {
    for (const p of ['/auth/callback', '/reset-password', '/verify', '/api/health', null]) {
      expect(isAnalyticsExcludedPath(p)).toBe(true);
    }
    for (const p of ['/', '/login', '/home', '/about']) {
      expect(isAnalyticsExcludedPath(p)).toBe(false);
    }
  });

  it('adds Cloudflare hosts to the CSP only when analytics is on', () => {
    vi.stubEnv('NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN', '');
    expect(buildNonceCSP('n')).not.toContain('cloudflareinsights.com');

    vi.stubEnv('NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN', '0123456789abcdef0123456789abcdef');
    const csp = buildNonceCSP('n');
    expect(csp).toMatch(/script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
    expect(csp).toMatch(/connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  });
});
