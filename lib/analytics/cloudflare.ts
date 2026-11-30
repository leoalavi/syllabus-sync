/**
 * Cloudflare Web Analytics settings. The site token is public (it ships in the
 * page) but is still read from env so analytics stays off until a founder
 * creates the site in the Cloudflare dashboard. See docs/monitoring.md.
 */
export const CF_WEB_ANALYTICS_BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
export const CF_WEB_ANALYTICS_SCRIPT_ORIGIN = 'https://static.cloudflareinsights.com';
export const CF_WEB_ANALYTICS_REPORT_ORIGIN = 'https://cloudflareinsights.com';

/** Token from env, or null when unset or malformed (32 hex characters). */
export function cfWebAnalyticsToken(
  value: string | undefined = process.env.NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN,
): string | null {
  const token = value?.trim();
  return token && /^[a-f0-9]{32}$/i.test(token) ? token : null;
}

/** Pages whose URLs can carry one-time codes or tokens: no beacon there. */
const EXCLUDED_PREFIXES = ['/auth', '/reset-password', '/verify', '/api'];

export function isAnalyticsExcludedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return true;
  return EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
