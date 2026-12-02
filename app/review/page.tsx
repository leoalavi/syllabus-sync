import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Info,
  KeyRound,
  Map,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { isReviewEnvironment, isUniversityMapEnabled } from '@/lib/review/flags';
import { REVIEW_INDEPENDENCE_STATEMENT, REVIEW_PRODUCTS } from '@/lib/review/products';

export const metadata: Metadata = {
  title: 'University review guide',
  robots: { index: false, follow: false },
};

const ICONS = {
  'syllabus-sync': CalendarDays,
  sylla: MessageSquare,
  'campus-navigation': Map,
} as const;

const TRY: Record<string, string[]> = {
  'syllabus-sync': [
    'Home: today’s classes, next deadline, workload and the week at a glance',
    'Calendar: month, week, day and agenda views',
    'Feed: campus events you can add to your calendar',
    'Campus: building search, place search and directions',
    'Settings: theme, 35 languages, notification preferences',
  ],
  sylla: [
    'Open it from the sidebar panel in Syllabus Sync, or on its own site',
    'Your Syllabus Sync sign-in carries over automatically',
    'Ask it to plan your week or break down an assessment',
    'Try the study tools: summaries, flashcards, quizzes, study plans',
  ],
  'campus-navigation': [
    'Search buildings, services, food and parking',
    'Search places off campus (results open in Google Maps)',
    'Walking, driving and transit directions on the map',
    '360° panoramas of selected buildings',
    'No sign-in needed beyond the review access screen',
  ],
};

/**
 * "Start here" page for the University's reviewers. Exists only on the private
 * review deployment (NEXT_PUBLIC_REVIEW_ENVIRONMENT=true); 404 elsewhere.
 * The limitations listed are driven by the same flags the build uses, so the
 * page cannot drift from what is actually deployed. English-only.
 */
export default function ReviewGuidePage() {
  if (!isReviewEnvironment()) notFound();

  const universityMap = isUniversityMapEnabled();
  // Mirror SYLLA_AI_PROVIDER on sylla-review / TFNSW_API_KEY on the Edge Functions.
  const syllaPreview = process.env.NEXT_PUBLIC_REVIEW_SYLLA_AI_MODE !== 'live';
  const liveDepartures = process.env.NEXT_PUBLIC_REVIEW_TFNSW_ENABLED === 'true';

  const limitations: { title: string; body: string }[] = [
    ...(syllaPreview
      ? [
          {
            title: 'Sylla is in AI preview mode',
            body: 'Replies are fixed sample text, not AI-generated, until the AI provider’s terms and cost controls are confirmed. The chat, study tools, usage limits and data handling all work as they will with live AI; every Sylla screen says when preview mode is on.',
          },
        ]
      : []),
    ...(universityMap
      ? []
      : [
          {
            title: 'The University campus map is withheld',
            body: 'The University’s campus map, its overlays and the crest it contains are not included until the University confirms they may be. Both Syllabus Sync and Campus Navigation use Google Maps and OpenStreetMap instead.',
          },
        ]),
    {
      title: 'Some campus photos are replaced',
      body: 'Photos whose photographer is still being confirmed, or that show University signage, are replaced with a neutral background in all three products. The 360° building panoramas, taken by the team, are included.',
    },
    {
      title: 'All academic data is fictional',
      body: 'Units, assessments, timetables, key dates, events and student profiles are synthetic. The production Course Handbook unit list and the University’s academic dates are replaced in this build.',
    },
    ...(liveDepartures
      ? []
      : [
          {
            title: 'Live transport departures are unavailable',
            body: 'Campus Navigation’s live departure board needs a Transport for NSW key that is not configured for this review, so it shows no departures. Directions still work.',
          },
        ]),
    {
      title: 'Registration, email and notifications are off',
      body: 'New accounts cannot be created, and no verification, password-reset, push or reminder messages are sent. Use the reviewer accounts provided.',
    },
  ];

  return (
    <div lang="en" className="mx-auto w-full max-w-5xl px-4 py-10 text-mq-content sm:px-6 lg:py-14">
      <header className="mb-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mq-primary/10 px-3 py-1 text-xs font-semibold text-mq-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Private University review
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Reviewer guide</h1>
        <p className="mt-3 max-w-3xl text-mq-content-secondary">
          A private environment prepared for Macquarie University’s internal review of Syllabus
          Sync, Sylla and Campus Navigation. Every account, unit, assessment, timetable, event and
          profile here is synthetic. No real student data, production credentials or administrative
          access is used.
        </p>
      </header>

      <section aria-labelledby="start" className="mb-12 grid gap-4 md:grid-cols-3">
        <h2 id="start" className="sr-only">
          Getting started
        </h2>
        {[
          {
            icon: KeyRound,
            title: '1. Sign in',
            body: (
              <>
                <Link href="/login" className="font-semibold text-mq-primary hover:underline">
                  Sign in to Syllabus Sync
                </Link>{' '}
                with a reviewer account supplied to you separately.
              </>
            ),
          },
          {
            icon: CalendarDays,
            title: '2. Explore',
            body: 'Each account already has a fictional semester: classes, assessments, to-dos and events.',
          },
          {
            icon: ArrowUpRight,
            title: '3. Switch products',
            body: 'Use the links in the banner at the top of every page to move between the three products.',
          },
        ].map(({ icon: Icon, title, body }) => (
          <div
            key={title}
            className="rounded-mq-xl border border-mq-border bg-mq-card-background p-5 shadow-sm"
          >
            <Icon className="h-5 w-5 text-mq-primary" aria-hidden="true" />
            <h3 className="mt-3 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-mq-content-secondary">{body}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="products" className="mb-12">
        <h2 id="products" className="mb-4 text-xl font-semibold">
          The three products
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {REVIEW_PRODUCTS.map((product) => {
            const Icon = ICONS[product.id];
            return (
              <article
                key={product.id}
                className="flex flex-col rounded-mq-xl border border-mq-border bg-mq-card-background p-5 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-mq-lg bg-mq-primary/10">
                    <Icon className="h-5 w-5 text-mq-primary" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-semibold">{product.name}</h3>
                </div>
                <p className="mt-3 text-sm text-mq-content-secondary">{product.summary}</p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  {TRY[product.id].map((item) => (
                    <li key={item} className="flex gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-mq-success"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {product.url && (
                  <a
                    href={product.url}
                    className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-full bg-mq-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-mq-primary/90"
                  >
                    Open {product.name}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="limitations" className="mb-12">
        <h2 id="limitations" className="text-xl font-semibold">
          What is different in this review environment
        </h2>
        <p className="mt-1 mb-4 text-sm text-mq-content-secondary">
          These are limits of the review setup, not of the products themselves.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {limitations.map(({ title, body }) => (
            <div
              key={title}
              className="flex gap-3 rounded-mq-xl border border-mq-border bg-mq-background-secondary p-4"
            >
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-mq-info" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-mq-content-secondary">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="content" className="mb-12">
        <h2 id="content" className="mb-4 text-xl font-semibold">
          University content and permissions
        </h2>
        <div className="overflow-hidden rounded-mq-xl border border-mq-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-mq-background-secondary text-mq-content-secondary">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Material
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  In this environment
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mq-border bg-mq-card-background">
              {[
                [
                  'Course Handbook unit facts and links',
                  'Permission pending',
                  'Removed; fictional units',
                ],
                ['Unit Guides', 'Permission pending', 'Not used; AI retrieval disabled in code'],
                ['Key academic dates', 'Permission pending', 'Removed; fictional session dates'],
                [
                  'Campus map, overlays and crest',
                  'Permission pending',
                  universityMap
                    ? 'Shown for private review only'
                    : 'Withheld; Google Maps and OpenStreetMap',
                ],
                [
                  'Campus photos showing University signage',
                  'Photographer being confirmed',
                  'Replaced with a neutral background',
                ],
                ['Building names and codes', 'Permission pending', 'Used for location search'],
                [
                  'Distribution, promotion, new users',
                  'On hold',
                  'No public release; registration closed',
                ],
              ].map(([material, status, here]) => (
                <tr key={material}>
                  <td className="px-4 py-2.5">{material}</td>
                  <td className="px-4 py-2.5 text-mq-content-secondary">{status}</td>
                  <td className="px-4 py-2.5">{here}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex gap-2 text-sm text-mq-content-secondary">
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Sylla does not scrape, index or ingest University Unit Guides or Course Handbook content.
          Attribution shown here is not treated as permission to reproduce University material.
        </p>
      </section>

      <section aria-labelledby="disclaimers-heading" id="disclaimers" className="mb-12">
        <h2 id="disclaimers-heading" className="mb-4 text-xl font-semibold">
          Disclaimers and attribution
        </h2>
        <dl className="space-y-3 text-sm">
          {REVIEW_PRODUCTS.map((product) => (
            <div key={product.id} className="rounded-mq-lg border border-mq-border p-4">
              <dt className="font-semibold">{product.name}</dt>
              <dd className="mt-1 text-mq-content-secondary">{product.disclaimer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="border-t border-mq-border pt-6 text-sm text-mq-content-secondary">
        <p>
          Questions or feedback:{' '}
          <a href="mailto:leo@leoalavi.dev" className="font-medium text-mq-primary hover:underline">
            leo@leoalavi.dev
          </a>
        </p>
        <p className="mt-2 text-xs">{REVIEW_INDEPENDENCE_STATEMENT}</p>
      </footer>
    </div>
  );
}
