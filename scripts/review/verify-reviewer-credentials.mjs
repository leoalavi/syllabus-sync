#!/usr/bin/env node
/**
 * Checks that each reviewer account in ~/.syllabus-sync-review/credentials.txt
 * can sign in to the PRIVATE review project, then signs that test session out.
 * Prints only "OK" / "FAIL" per account: never a password or token.
 *
 *   node scripts/review/verify-reviewer-credentials.mjs
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const URL_BASE = 'https://hellzfoicjzyibugdfzb.supabase.co'; // syllabus-sync-review
const PUBLISHABLE_KEY = 'sb_publishable_2tlxApyV_Uv_h30nAs694A_BVKnejGf'; // public by design
const file = process.argv[2] ?? join(homedir(), '.syllabus-sync-review', 'credentials.txt');

const accounts = readFileSync(file, 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.split('\t'))
  .filter((parts) => parts.length === 2);

let failures = 0;
for (const [email, password] of accounts) {
  const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  const ok = res.ok && typeof body.access_token === 'string';
  if (ok) {
    // End the test session so it doesn't linger.
    await fetch(`${URL_BASE}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${body.access_token}` },
    });
  } else {
    failures++;
  }
  console.log(`${email}: ${ok ? 'OK' : `FAIL (${res.status} ${body.error_code ?? ''})`}`);
}
if (accounts.length !== 3) {
  console.log(`expected 3 accounts, found ${accounts.length}`);
  failures++;
}
process.exit(failures ? 1 : 0);
