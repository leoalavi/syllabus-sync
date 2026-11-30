// This file configures the initialization of Sentry on the client.
// The config you add here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import { scrubSentryEvent } from '@/lib/observability/sentry-scrub';

export {};

// Only initialize Sentry if DSN is configured
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const sentryEnabled =
  Boolean(dsn) &&
  (process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_SENTRY_ENABLED === 'true');

if (sentryEnabled) {
  void import('@sentry/nextjs')
    .then((Sentry) => {
      Sentry.init({
        dsn,

        // Privacy (docs/monitoring.md): errors only. No performance traces,
        // no Session Replay, and no default PII (IP address, cookies, bodies).
        tracesSampleRate: 0,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        sendDefaultPii: false,

        // Setting this option to true will print useful information to the console while you're setting up Sentry.
        debug: false,

        // Environment tagging
        environment:
          process.env.NEXT_PUBLIC_DEPLOYMENT_ENV ??
          process.env.NEXT_PUBLIC_VERCEL_ENV ??
          process.env.NODE_ENV ??
          'development',

        // Only send errors in production (unless explicitly enabled)
        enabled:
          process.env.NODE_ENV === 'production' ||
          process.env.NEXT_PUBLIC_SENTRY_ENABLED === 'true',

        // Filter out sensitive data.
        // Headers, request body, cookies and query string — see
        // lib/observability/sentry-scrub.ts for why the body matters here.
        beforeSend(event) {
          return scrubSentryEvent(event);
        },

        // Ignore common non-actionable errors
        ignoreErrors: [
          // Network errors
          'Failed to fetch',
          'NetworkError',
          'Load failed',
          'ChunkLoadError',
          // Browser extensions
          'chrome-extension://',
          'moz-extension://',
          // User cancellation
          'AbortError',
          // Non-actionable React errors
          'ResizeObserver loop',
          // Hydration mismatches (usually browser extension interference)
          'Hydration failed',
          'Text content does not match',
        ],
      });
    })
    .catch((error) => {
      console.warn('Sentry client init failed:', error);
    });
}
