/**
 * The review-only migrations (default-privilege bootstrap and least-privilege
 * grants) must never reach production's migration folder, and the review
 * apply script must wrap the production chain with them in the right order.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const reviewDir = 'supabase/review-migrations';
const prodDir = 'supabase/migrations';

describe('review-only migrations', () => {
  it('live outside supabase/migrations', () => {
    const review = readdirSync(reviewDir).sort();
    expect(review).toEqual([
      '00000000000001_review_bootstrap_default_privileges.sql',
      '99999999999998_review_function_least_privilege.sql',
      '99999999999999_review_least_privilege.sql',
    ]);
    const prod = readdirSync(prodDir);
    for (const f of review) expect(prod).not.toContain(f);
    expect(prod.some((f) => f.includes('review_'))).toBe(false);
  });

  it('bracket every production migration by version', () => {
    const versions = readdirSync(prodDir).map((f) => f.split('_')[0]);
    expect(versions.every((v) => v > '00000000000001' && v < '99999999999998')).toBe(true);
  });

  it('end with no blanket or RLS-bypassing grants', () => {
    const sql = readFileSync(`${reviewDir}/99999999999999_review_least_privilege.sql`, 'utf8');
    expect(sql).toMatch(/revoke all on public\.%I from anon, authenticated, service_role/);
    expect(sql).toMatch(/r\.role_name <> 'anon' or 'anon' = any\(pol\.roles\)/);
    expect(sql).toMatch(/privilege_type in \('TRUNCATE', 'REFERENCES', 'TRIGGER'\)/);
    expect(sql).toMatch(
      /alter default privileges for role postgres in schema public revoke all on tables/,
    );
  });

  it('are applied by the review script, only to the review project', () => {
    const script = readFileSync('scripts/review/apply-review-migrations.sh', 'utf8');
    expect(script).toContain('review-migrations/00000000000001_');
    expect(script).toContain('review-migrations/99999999999998_');
    expect(script).toContain('review-migrations/99999999999999_');
    expect(script).toContain('EXPECTED_REVIEW_REF="hellzfoicjzyibugdfzb"');
    expect(script).toContain('--dry-run');
    expect(script).not.toMatch(/^\s*supabase link/m);
  });
});
