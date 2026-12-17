import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/lib/config';
import { getConfiguredAppOrigin } from '@/lib/platform/runtime';
import { PRIVACY_POLICY } from '@/lib/legal/privacy-policy';
import { TERMS } from '@/lib/legal/terms';

export default function sitemap(): MetadataRoute.Sitemap {
  // BA-0040: resolved at call time rather than from a constant captured at import,
  // so the origin reflects the environment the request is served in.
  const baseUrl = getConfiguredAppOrigin() ?? APP_CONFIG.url;
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
  ];

  // Legal pages are listed only once published; drafts carry noindex.
  const drafts = [
    ...(TERMS.status === 'draft' ? [`${baseUrl}/terms`] : []),
    ...(PRIVACY_POLICY.status === 'draft' ? [`${baseUrl}/privacy`] : []),
  ];
  return entries.filter((entry) => !drafts.includes(entry.url));
}
