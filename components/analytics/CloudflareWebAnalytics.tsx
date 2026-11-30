'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  CF_WEB_ANALYTICS_BEACON_SRC,
  cfWebAnalyticsToken,
  isAnalyticsExcludedPath,
} from '@/lib/analytics/cloudflare';

/**
 * Cloudflare Web Analytics beacon (cookieless, aggregate page views).
 *
 * Off unless NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN is set at build time. Never
 * loaded on pages whose URL can carry one-time codes (email verification,
 * password reset, auth callbacks), so those codes cannot reach the beacon.
 * See docs/monitoring.md.
 */
export default function CloudflareWebAnalytics({ nonce }: { nonce?: string }) {
  const pathname = usePathname();
  const token = cfWebAnalyticsToken();

  useEffect(() => {
    if (!token || isAnalyticsExcludedPath(pathname)) return;
    if (document.querySelector('script[data-cf-beacon]')) return;
    const script = document.createElement('script');
    script.defer = true;
    script.src = CF_WEB_ANALYTICS_BEACON_SRC;
    script.dataset.cfBeacon = JSON.stringify({ token, spa: true });
    if (nonce) script.nonce = nonce;
    document.body.appendChild(script);
  }, [token, pathname, nonce]);

  return null;
}
