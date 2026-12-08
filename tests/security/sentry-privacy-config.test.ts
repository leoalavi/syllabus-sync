/**
 * Privacy settings for error monitoring (docs/monitoring.md, founder decision
 * 2026-11-30): errors only, no Session Replay, no default PII, no query
 * strings, no console breadcrumbs, no user identifiers beyond an opaque id.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scrubSentryEvent, stripUrlQuery } from '@/lib/observability/sentry-scrub';

const CONFIGS = ['config/sentry/sentry.client.config.ts'];

describe('Sentry configuration', () => {
  it.each(CONFIGS)('%s sends errors only, without default PII', (file) => {
    const src = readFileSync(file, 'utf8');
    expect(src).toContain('sendDefaultPii: false');
    expect(src).toContain('tracesSampleRate: 0,');
    expect(src).not.toMatch(/replayIntegration/);
    expect(src).not.toMatch(/replays(Session|OnError)SampleRate:\s*(0\.\d*[1-9]|1)/);
    expect(src).toContain('scrubSentryEvent');
  });

  // The config once sat unused: nothing imported it, so a DSN did nothing.
  it('is actually loaded by the browser', () => {
    expect(readFileSync('instrumentation-client.ts', 'utf8')).toContain(
      'config/sentry/sentry.client.config',
    );
  });
});

describe('scrubSentryEvent privacy rules', () => {
  it('strips query strings and fragments from the request URL', () => {
    const event = scrubSentryEvent({
      request: { url: 'https://www.syllabus-sync.app/auth/callback?code=secret#access_token=t' },
    });
    expect(event.request?.url).toBe('https://www.syllabus-sync.app/auth/callback');
  });

  it('strips query strings from breadcrumb URLs and drops console breadcrumbs', () => {
    const event = scrubSentryEvent({
      breadcrumbs: [
        { category: 'fetch', data: { url: '/api/maps/routes?lat=-33.77&lng=151.11', method: 'POST' } },
        { category: 'navigation', data: { from: '/map?building=C5C', to: '/login?redirectTo=%2Fhome' } },
        { category: 'console', data: { arguments: ['student data'] } },
      ],
    });
    expect(event.breadcrumbs).toEqual([
      { category: 'fetch', data: { url: '/api/maps/routes', method: 'POST' } },
      { category: 'navigation', data: { from: '/map', to: '/login' } },
    ]);
  });

  it('keeps only an opaque user id', () => {
    const event = scrubSentryEvent({
      user: { id: 'u-1', email: 'student@example.com', ip_address: '1.2.3.4', username: 'x' },
    });
    expect(event.user).toEqual({ id: 'u-1' });
  });

  it('leaves non-string values alone', () => {
    expect(stripUrlQuery(undefined)).toBeUndefined();
    expect(stripUrlQuery('/plain/path')).toBe('/plain/path');
  });
});
