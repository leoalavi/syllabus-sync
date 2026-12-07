import { getAuthCookieDomain } from '@/lib/supabase/cookie-options';

/**
 * When the student was last active in any tab of Syllabus Sync or Sylla.
 *
 * Both apps share one sign-in, so one idle tab must not sign the student out
 * while they are working in another. A cookie is used because localStorage
 * isn't shared with sylla.syllabus-sync.app. It holds only a timestamp.
 * Sylla writes the same cookie (Sylla: lib/sylla/shared-activity.ts).
 */
export const ACTIVITY_COOKIE = 'ss-last-active';

export function recordSharedActivity(now = Date.now()): void {
  if (typeof document === 'undefined') return;
  const domain = getAuthCookieDomain();
  const scope = domain ? `; Domain=${domain}; Secure` : '';
  document.cookie = `${ACTIVITY_COOKIE}=${now}; Path=/; Max-Age=3600; SameSite=Lax${scope}`;
}

/** Timestamp of the last activity, or null if unknown (or in the future). */
export function lastSharedActivity(now = Date.now()): number | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${ACTIVITY_COOKIE}=(\\d+)`));
  const value = match ? Number(match[1]) : NaN;
  return Number.isFinite(value) && value <= now ? value : null;
}
