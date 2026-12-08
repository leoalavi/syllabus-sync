import { describe, expect, it } from 'vitest';
import { describeServerError, sentryEnvelope } from '@/lib/observability/server-errors';

const error = Object.assign(new Error('duplicate key (email)=(student@example.com)'), {
  digest: '123',
  stack:
    'Error: duplicate key (email)=(student@example.com)\n  second message line at noon\n    at save (/app/x.js:10:5)\n    at /app/y.js:2:1',
});
const report = describeServerError(
  error,
  { path: '/units/abc?token=secret', method: 'POST' },
  { routePath: '/units/[id]' },
);
const dsn = `https://${'a'.repeat(32)}@o1.ingest.de.sentry.io/42`;

describe('server error reports', () => {
  it('keep the location and drop the message, path and query', () => {
    expect(report).toEqual({
      name: 'Error',
      digest: '123',
      route: '/units/[id]',
      method: 'POST',
      stack: ['at save (/app/x.js:10:5)', 'at /app/y.js:2:1'],
    });
    const body = sentryEnvelope(dsn, report)!.body;
    expect(body).not.toMatch(/student@example|secret|duplicate/);
    expect(body.split('\n')).toHaveLength(3);
  });

  it('never include the query when there is no route pattern', () => {
    expect(describeServerError('x', { path: '/a?b=c', method: 'GET' }, {}).route).toBe('/a');
  });

  it('go nowhere without a valid Sentry DSN', () => {
    expect(sentryEnvelope(undefined, report)).toBeNull();
    expect(sentryEnvelope('https://evil.test/1', report)).toBeNull();
    expect(sentryEnvelope(dsn, report)!.url).toMatch(/^https:\/\/o1\.ingest\.de\.sentry\.io\/api\/42\//);
  });
});
