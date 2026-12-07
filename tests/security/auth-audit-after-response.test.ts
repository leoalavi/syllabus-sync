import type { NextRequest } from 'next/server';
import { expect, it, vi } from 'vitest';

const { after, insert } = vi.hoisted(() => ({ after: vi.fn(), insert: vi.fn() }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after,
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert }) }) }));

import { logAuthAuditEvent } from '@/lib/security/auth-audit';

// On Cloudflare Workers an un-awaited write is cancelled when the response is
// sent, which silently lost every sign-in audit row.
it('keeps the Worker alive until the audit row is written', async () => {
  let written = false;
  insert.mockReturnValue(
    Promise.resolve().then(() => {
      written = true;
      return { error: null };
    }),
  );
  logAuthAuditEvent('signin_failed', new Request('https://x.test') as unknown as NextRequest);
  expect(after).toHaveBeenCalledTimes(1);
  await after.mock.calls[0][0]();
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ event_type: 'signin_failed' }));
  expect(written).toBe(true);
});
