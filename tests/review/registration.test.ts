/**
 * Registration restriction (prepared 1 Dec 2026). Closing registration must
 * stop new accounts on every path while leaving existing users untouched, and
 * leaving the flag unset must keep today's production behaviour.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  isRegistrationOpen,
  isReviewEnvironment,
  isUniversityMapEnabled,
} from '@/lib/review/flags';
import { isJustCreatedAccount, isSignupsDisabledError } from '@/lib/auth/registrationGate';

const createServerClientMock = vi.fn();
const createAdminClientMock = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => createServerClientMock(),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => createAdminClientMock(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  createServerClientMock.mockReset();
  createAdminClientMock.mockReset();
});

describe('deployment flags', () => {
  it('keep production behaviour when unset', () => {
    expect(isRegistrationOpen(undefined)).toBe(true);
    expect(isUniversityMapEnabled(undefined)).toBe(true);
    expect(isReviewEnvironment(undefined)).toBe(false);
  });

  it('close registration and withhold the map only on an explicit false', () => {
    for (const value of ['false', 'FALSE', ' 0 ', 'no', 'off', 'closed']) {
      expect(isRegistrationOpen(value)).toBe(false);
      expect(isUniversityMapEnabled(value)).toBe(false);
    }
    for (const value of ['true', '', 'anything']) {
      expect(isRegistrationOpen(value)).toBe(true);
      expect(isUniversityMapEnabled(value)).toBe(true);
    }
  });

  it('turn review mode on only on an explicit true', () => {
    expect(isReviewEnvironment('true')).toBe(true);
    expect(isReviewEnvironment('false')).toBe(false);
    expect(isReviewEnvironment('review')).toBe(false);
  });
});

describe('registration gate helpers', () => {
  it('recognises Supabase "sign-ups disabled" errors', () => {
    expect(isSignupsDisabledError('Signups not allowed for this instance')).toBe(true);
    expect(isSignupsDisabledError('Sign ups are not allowed')).toBe(true);
    expect(isSignupsDisabledError('access_denied')).toBe(false);
    expect(isSignupsDisabledError(null)).toBe(false);
  });

  it('treats only accounts created moments ago as new', () => {
    const now = Date.parse('2026-12-01T10:00:00Z');
    expect(isJustCreatedAccount('2026-12-01T09:59:30Z', now)).toBe(true);
    expect(isJustCreatedAccount('2026-12-01T09:50:00Z', now)).toBe(false);
    expect(isJustCreatedAccount('2025-03-01T00:00:00Z', now)).toBe(false);
    expect(isJustCreatedAccount('not a date', now)).toBe(false);
    expect(isJustCreatedAccount(undefined, now)).toBe(false);
  });
});

describe('POST /api/auth/signup while registration is closed', () => {
  it('refuses with 403 before touching the database', async () => {
    vi.stubEnv('NEXT_PUBLIC_REGISTRATION_OPEN', 'false');
    const { POST } = await import('@/app/api/auth/signup/route');
    const res = await POST(
      new NextRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email: 'new@example.com', password: 'Abcdefghijk1!' }),
        headers: { 'content-type': 'application/json' },
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(JSON.stringify(body)).toContain('New registrations are currently closed');
    expect(createAdminClientMock).not.toHaveBeenCalled();
    expect(createServerClientMock).not.toHaveBeenCalled();
  });
});

describe('/auth/callback while registration is closed', () => {
  function oauthClient(user: Record<string, unknown>) {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const maybeSingle = vi
      .fn()
      .mockResolvedValue({ data: { faculty: 'Science', course: 'BIT', year: '2' } });
    createServerClientMock.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null, data: { user } }),
        signOut,
      },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
    });
    return { signOut };
  }

  it('explains a Supabase "sign-ups disabled" refusal', async () => {
    const { GET } = await import('@/app/auth/callback/route');
    const res = await GET(
      new NextRequest(
        'http://localhost/auth/callback?error=access_denied&error_description=Signups+not+allowed+for+this+instance&flow=oauth',
      ),
    );
    expect(new URL(res.headers.get('location')!).searchParams.get('error')).toBe(
      'registration_closed',
    );
  });

  it('signs out a Google account created by this sign-in', async () => {
    vi.stubEnv('NEXT_PUBLIC_REGISTRATION_OPEN', 'false');
    const { signOut } = oauthClient({
      id: 'new',
      app_metadata: { provider: 'google' },
      created_at: new Date().toISOString(),
    });
    const { GET } = await import('@/app/auth/callback/route');
    const res = await GET(new NextRequest('http://localhost/auth/callback?code=c&flow=oauth'));
    expect(res.headers.get('location')).toBe('http://localhost/login?error=registration_closed');
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('lets an existing Google user in', async () => {
    vi.stubEnv('NEXT_PUBLIC_REGISTRATION_OPEN', 'false');
    const { signOut } = oauthClient({
      id: 'old',
      app_metadata: { provider: 'google' },
      created_at: '2026-03-01T00:00:00Z',
    });
    const { GET } = await import('@/app/auth/callback/route');
    const res = await GET(new NextRequest('http://localhost/auth/callback?code=c&flow=oauth'));
    expect(res.headers.get('location')).toBe('http://localhost/home');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('lets a new Google user in while registration is open', async () => {
    const { signOut } = oauthClient({
      id: 'new',
      app_metadata: { provider: 'google' },
      created_at: new Date().toISOString(),
    });
    const { GET } = await import('@/app/auth/callback/route');
    const res = await GET(new NextRequest('http://localhost/auth/callback?code=c&flow=oauth'));
    expect(res.headers.get('location')).toBe('http://localhost/home');
    expect(signOut).not.toHaveBeenCalled();
  });
});
