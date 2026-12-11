import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTrustedOrigin } from '@/lib/security/ip';

const request = (origin: string) =>
  new NextRequest('https://www.syllabus-sync.app/api/test', {
    method: 'POST',
    headers: { origin },
  });

describe('trusted origin without a configured app URL', () => {
  afterEach(() => vi.unstubAllEnvs());

  // The Vercel account was deleted on 11 Dec 2026, so its *.vercel.app name
  // could be registered by anyone and must never be trusted.
  it('does not trust the old Vercel name', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(isTrustedOrigin(request('https://syllabus-sync.vercel.app'))).toBe(false);
    expect(isTrustedOrigin(request('https://evil.syllabus-sync.vercel.app'))).toBe(false);
    expect(isTrustedOrigin(request('https://www.syllabus-sync.app'))).toBe(true);
  });
});
