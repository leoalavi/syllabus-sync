import { Metadata } from 'next';
import { Suspense } from 'react';
import { APP_CONFIG } from '@/lib/config';
import { PRIVACY_POLICY } from '@/lib/legal/privacy-policy';
import PrivacyPolicyClient from './privacy-client';

export const metadata: Metadata = {
  title: `Privacy Policy — ${APP_CONFIG.name}`,
  description:
    'How Syllabus Sync, Sylla and Campus Navigation collect, use and protect personal information.',
  alternates: { canonical: '/privacy' },
  // Unapproved drafts stay out of search results until they are published.
  robots: PRIVACY_POLICY.status === 'draft' ? { index: false, follow: true } : undefined,
  openGraph: {
    title: `Privacy Policy — ${APP_CONFIG.name}`,
    description:
      'How Syllabus Sync, Sylla and Campus Navigation collect, use and protect personal information.',
    type: 'website',
  },
};

function PrivacySkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading privacy policy"
      className="min-h-screen bg-mq-background"
    >
      <div className="h-40 bg-mq-primary/20 animate-pulse" />
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-5 w-48 bg-mq-border rounded animate-pulse" />
            <div className="h-4 w-full bg-mq-border/60 rounded animate-pulse" />
            <div className="h-4 w-3/4 bg-mq-border/60 rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <Suspense fallback={<PrivacySkeleton />}>
      <PrivacyPolicyClient />
    </Suspense>
  );
}
