/**
 * The private University review Worker (wrangler.jsonc env.review) must stay
 * isolated, closed and unindexed, and must not change production.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function parseJsonc(text: string) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === '\\') out += text[++i] ?? '';
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else {
      out += ch;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

const config = parseJsonc(readFileSync('wrangler.jsonc', 'utf8'));
const review = config.env.review;

describe('wrangler env.review', () => {
  it('is a separate Worker reachable only through its custom domain', () => {
    expect(review.name).toBe('syllabus-sync-review');
    expect(review.name).not.toBe(config.name);
    expect(review.workers_dev).toBe(false);
    expect(review.preview_urls).toBe(false);
    expect(review.routes).toEqual([{ pattern: 'review.syllabus-sync.app', custom_domain: true }]);
    expect(review.services[0].service).toBe('syllabus-sync-review');
  });

  it('puts every request, static assets included, through the Access guard', () => {
    expect(review.main).toBe('cloudflare/review-worker.js');
    expect(review.assets.run_worker_first).toBe(true);
    expect(review.assets.html_handling).toBe('none');
    expect(review.assets.not_found_handling).toBe('none');
    expect(review.vars.ACCESS_REQUIRED).toBe('true');
    expect(readFileSync('cloudflare/review-worker.js', 'utf8')).toContain('createReviewHandler');
  });

  it('runs no cron jobs', () => {
    expect(review.triggers).toEqual({ crons: [] });
    expect(readFileSync('cloudflare/review-worker.js', 'utf8')).not.toMatch(/scheduled\s*[(:]/);
  });

  it('closes registration, withholds the University map and marks itself as review', () => {
    expect(review.vars.NEXT_PUBLIC_REGISTRATION_OPEN).toBe('false');
    expect(review.vars.NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED).toBe('false');
    expect(review.vars.NEXT_PUBLIC_REVIEW_ENVIRONMENT).toBe('true');
    expect(review.vars.NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION).toBeUndefined();
  });

  it('points only at review hosts and keeps production security posture', () => {
    expect(review.vars.DEPLOYMENT_ENV).toBe('production');
    for (const [key, value] of Object.entries<string>(review.vars)) {
      if (/^https?:\/\//.test(value) || key.endsWith('_ORIGINS')) {
        for (const origin of value.split(',')) {
          expect(new URL(origin).hostname, key).toMatch(
            /^(review|sylla-review|navigation-review)\.syllabus-sync\.app$/,
          );
        }
      }
    }
    expect(review.vars.WEBAUTHN_RP_ID).toBe('review.syllabus-sync.app');
  });

  it('holds no keys or secrets in the committed config', () => {
    const keys = Object.keys(review.vars);
    for (const forbidden of [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'GOOGLE_ROUTES_API_KEY',
      'CRON_SECRET',
    ]) {
      expect(keys).not.toContain(forbidden);
    }
  });
});

describe('production Worker config', () => {
  it('is unchanged by the review environment', () => {
    expect(config.name).toBe('syllabus-sync-production');
    expect(config.main).toBe('cloudflare/worker.js');
    expect(config.vars.NEXT_PUBLIC_APP_URL).toBe('https://www.syllabus-sync.app');
    // Closed in production too since 3 Dec 2026 (University permission pending).
    expect(config.vars.NEXT_PUBLIC_REGISTRATION_OPEN).toBe('false');
    // Withheld in production too until the University gives written permission.
    expect(config.vars.NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED).toBe('false');
    for (const key of [
      'NEXT_PUBLIC_REVIEW_ENVIRONMENT',
      'ACCESS_REQUIRED',
    ]) {
      expect(config.vars[key], key).toBeUndefined();
    }
    expect(config.triggers.crons).toHaveLength(5);
  });
});
