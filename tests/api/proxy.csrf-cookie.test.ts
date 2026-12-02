/**
 * Regression: the CSRF cookie must not be set on server-action POST responses.
 * A cookie on an action response makes Next.js refresh the route, remounting
 * the page; on /login this wiped the "Invalid email or password" message
 * ~30 ms after it appeared (found via e2e/authenticated.spec.ts).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
      signOut: vi.fn(),
      mfa: { getAuthenticatorAssuranceLevel: vi.fn() },
    },
  })),
}));

function setsCsrfCookie(res: Response): boolean {
  return (res.headers.get('set-cookie') ?? '').includes('__Host-csrf=');
}

describe('proxy CSRF cookie issuance', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'eyJ.test';
  });

  it('issues the cookie when a page is loaded without one', async () => {
    const { proxy } = await import('@/lib/proxy');
    const res = await proxy(new NextRequest('http://localhost/login'));
    expect(setsCsrfCookie(res)).toBe(true);
  });

  it('does not set a cookie on a server-action POST, so the page is not refreshed', async () => {
    const { proxy } = await import('@/lib/proxy');
    const res = await proxy(
      new NextRequest('http://localhost/login', {
        method: 'POST',
        headers: {
          'next-action': 'abc123',
          origin: 'http://localhost',
          host: 'localhost',
          'content-type': 'text/plain',
        },
        body: '[]',
      }),
    );
    expect(res.status, 'the action request must pass the origin check').toBe(200);
    expect(setsCsrfCookie(res)).toBe(false);
  });
});
