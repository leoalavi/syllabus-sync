/**
 * Every Cloudflare Cron Trigger in wrangler.jsonc must map to a route in
 * cloudflare/worker.js (CRON_ROUTES), and every mapped route must exist.
 *
 * Regression for the gap found in the 2026-07-22 backend audit (lane K) and
 * again on 2026-11-30: push reminders had a route but no schedule, so no
 * reminder was ever sent from production.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function wranglerCrons(): string[] {
  const text = readFileSync('wrangler.jsonc', 'utf8');
  const block = text.match(/"crons"\s*:\s*\[([^\]]*)\]/);
  if (!block) throw new Error('no crons in wrangler.jsonc');
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function workerCronRoutes(): Record<string, string> {
  const text = readFileSync('cloudflare/worker.js', 'utf8');
  const block = text.match(/const CRON_ROUTES = \{([\s\S]*?)\};/);
  if (!block) throw new Error('no CRON_ROUTES in cloudflare/worker.js');
  return Object.fromEntries(
    [...block[1].matchAll(/'([^']+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
  );
}

describe('Cloudflare cron schedules', () => {
  it('maps every wrangler cron trigger to a route, and nothing else', () => {
    expect(Object.keys(workerCronRoutes()).sort()).toEqual(wranglerCrons().sort());
  });

  it('points every schedule at an existing API route', () => {
    for (const route of Object.values(workerCronRoutes())) {
      expect(existsSync(path.join('app', route, 'route.ts')), route).toBe(true);
    }
  });

  it('schedules push reminders and data retention', () => {
    const routes = Object.values(workerCronRoutes());
    expect(routes).toContain('/api/cron/push-reminders');
    expect(routes).toContain('/api/cron/data-retention');
  });

  it('stays within the Workers Free plan limit of five triggers', () => {
    expect(wranglerCrons().length).toBeLessThanOrEqual(5);
  });
});
