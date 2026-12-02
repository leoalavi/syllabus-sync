#!/usr/bin/env node
/**
 * Seeds the REVIEW Supabase project with three reviewer accounts and a full
 * synthetic semester (scripts/review/review-dataset.mjs).
 *
 *   node scripts/review/seed-review.mjs --url https://<review-ref>.supabase.co --confirm <review-ref>
 *   node scripts/review/seed-review.mjs --url http://127.0.0.1:55321 --local   (local test stack)
 *
 * The service-role key is read from REVIEW_SUPABASE_SERVICE_ROLE_KEY or a
 * hidden prompt; it is never printed or written anywhere.
 *
 * Safety:
 *   - refuses the production project, and any hosted project unless
 *     --confirm repeats its ref;
 *   - accounts are ordinary users (no role, no admin metadata) and are
 *     verified as such after creation;
 *   - new passwords are random and written ONLY to a mode-600 file outside
 *     the repository (--credentials-out, default
 *     ~/.syllabus-sync-review/credentials.txt). Move them to your password
 *     manager and delete the file. Existing accounts keep their password
 *     unless --reset-passwords is given;
 *   - only rows belonging to the reviewer accounts, and the synthetic public
 *     events, are written or replaced. Re-running is safe.
 *   - sets app_config.signup_enabled = false (registration stays closed);
 *   - clears the reviewer accounts' audit_logs before re-seeding;
 *   - --purge-sample-events (founder approval required) permanently deletes
 *     the sample public events created by the migration chain.
 */
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { createClient } from '@supabase/supabase-js';
import {
  REVIEW_PERSONAS,
  REVIEW_PUBLIC_EVENT_IDS,
  buildPersonaRows,
  buildPublicEvents,
} from './review-dataset.mjs';

const PRODUCTION_SUPABASE_REF = 'cxsqlgvbwtevkkljzolg';
const EXPECTED_REVIEW_REF = 'hellzfoicjzyibugdfzb'; // syllabus-sync-review

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}
const has = (name) => process.argv.includes(name);
const fail = (msg) => {
  console.error(`✖ ${msg}`);
  process.exit(1);
};

const url = arg('--url');
const local = has('--local');
const resetPasswords = has('--reset-passwords');
const credentialsOut = resolve(
  arg('--credentials-out') ?? join(homedir(), '.syllabus-sync-review', 'credentials.txt'),
);

if (!url) fail('Pass --url (the review project URL).');
let target;
try {
  target = new URL(url);
} catch {
  fail('--url is not a URL.');
}
if (url.includes(PRODUCTION_SUPABASE_REF)) fail('That is the PRODUCTION project. Refusing.');
if (local) {
  if (!['127.0.0.1', 'localhost'].includes(target.hostname))
    fail('--local only accepts 127.0.0.1/localhost.');
} else {
  const ref = target.hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1];
  if (target.protocol !== 'https:' || !ref) fail('--url must be https://<ref>.supabase.co.');
  if (ref !== EXPECTED_REVIEW_REF)
    fail(`Only the review project (${EXPECTED_REVIEW_REF}) may be seeded.`);
  if (arg('--confirm') !== ref) fail(`Repeat the review project ref to confirm: --confirm ${ref}`);
}

async function readSecret(prompt) {
  if (process.env.REVIEW_SUPABASE_SERVICE_ROLE_KEY)
    return process.env.REVIEW_SUPABASE_SERVICE_ROLE_KEY.trim();
  if (!process.stdin.isTTY) fail('Set REVIEW_SUPABASE_SERVICE_ROLE_KEY or run in a terminal.');
  process.stdout.write(prompt);
  const rl = createInterface({ input: process.stdin, terminal: true });
  rl._writeToOutput = () => {}; // hide input
  const value = await new Promise((r) => rl.question('', r));
  rl.close();
  process.stdout.write('\n');
  return value.trim();
}

function newPassword() {
  // 24 chars from a URL-safe alphabet, plus guaranteed classes for the app's policy.
  return `${randomBytes(18).toString('base64url')}Aa1!`;
}

const serviceKey = await readSecret('Review project service-role key (hidden): ');
if (!serviceKey) fail('No service-role key given.');

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function must(promise, what) {
  const { data, error } = await promise;
  if (error) fail(`${what}: ${error.message}`);
  return data;
}

// Sanity: the target must look like a Syllabus Sync database.
await must(db.from('app_config').select('key').limit(1), 'Schema check (app_config)');

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------
const existing = new Map();
for (let page = 1; ; page++) {
  const data = await must(db.auth.admin.listUsers({ page, perPage: 200 }), 'List users');
  for (const u of data.users) existing.set(u.email?.toLowerCase(), u);
  if (data.users.length < 200) break;
}

const credentials = [];
const now = new Date();

for (const persona of REVIEW_PERSONAS) {
  let user = existing.get(persona.email);
  if (!user) {
    const password = newPassword();
    const data = await must(
      db.auth.admin.createUser({
        email: persona.email,
        password,
        email_confirm: true,
        user_metadata: { full_name: persona.fullName },
      }),
      `Create ${persona.email}`,
    );
    user = data.user;
    credentials.push([persona.email, password]);
    console.log(`  + created ${persona.email}`);
  } else if (resetPasswords) {
    const password = newPassword();
    await must(db.auth.admin.updateUserById(user.id, { password }), `Reset ${persona.email}`);
    credentials.push([persona.email, password]);
    console.log(`  ↻ password reset for ${persona.email}`);
  } else {
    console.log(`  = ${persona.email} exists (password unchanged)`);
  }

  // No administrative privileges: refuse to continue if anything says otherwise.
  const fresh = (await must(db.auth.admin.getUserById(user.id), 'Read user')).user;
  const meta = { ...fresh.app_metadata, ...fresh.user_metadata };
  if (
    'role' in meta ||
    'roles' in meta ||
    'is_admin' in meta ||
    'admin' in meta ||
    fresh.role !== 'authenticated'
  ) {
    fail(
      `${persona.email} has unexpected role metadata. Fix it in the dashboard before continuing.`,
    );
  }

  const uid = user.id;

  // Profile (row is created by the auth trigger; make sure it exists, then fill it).
  await must(
    db.from('profiles').upsert(
      {
        id: uid,
        email: persona.email,
        full_name: persona.fullName,
        course: persona.course,
        year: persona.year,
        faculty: persona.faculty,
      },
      { onConflict: 'id' },
    ),
    'Profile',
  );

  await must(
    db.from('user_preferences').upsert(
      {
        user_id: uid,
        theme: persona.theme,
        notifications_enabled: true,
        email_notifications: false,
        push_notifications: false,
      },
      { onConflict: 'user_id' },
    ),
    'Preferences',
  );

  // Replace this reviewer's synthetic content.
  // Activity history starts clean too (synthetic accounts only).
  await must(db.from('audit_logs').delete().eq('user_id', uid), 'Clear audit_logs');
  for (const table of [
    'notifications',
    'events',
    'todos',
    'deadlines',
    'xp_events',
    'sylla_ai_requests',
  ]) {
    await must(db.from(table).delete().eq('user_id', uid), `Clear ${table}`);
  }
  await must(db.from('units').delete().eq('user_id', uid), 'Clear units'); // class_times cascade

  const rows = buildPersonaRows(persona, uid, now);
  const units = await must(db.from('units').insert(rows.units).select('id, code'), 'Units');
  const unitIdByCode = new Map(units.map((u) => [u.code, u.id]));

  const classTimes = persona.units.flatMap((u) =>
    u.classes.map(([day, start_time, end_time]) => ({
      unit_id: unitIdByCode.get(u.code),
      day,
      start_time,
      end_time,
    })),
  );
  await must(db.from('class_times').insert(classTimes), 'Class times');

  await must(
    db
      .from('deadlines')
      .insert(rows.deadlines.map((d) => ({ ...d, unit_id: unitIdByCode.get(d.unit_code) }))),
    'Deadlines',
  );
  await must(db.from('todos').insert(rows.todos), 'To-dos');
  await must(db.from('events').insert(rows.events), 'Events');
  await must(db.from('notifications').insert(rows.notifications), 'Notifications');

  // Gamification totals are set last so triggers fired by the inserts above
  // don't leave odd numbers.
  await must(
    db.from('gamification_profiles').upsert(
      {
        user_id: uid,
        xp: persona.gamification.xp,
        streak_days: persona.gamification.streak,
        longest_streak: persona.gamification.longest,
        last_activity_date: now.toISOString().slice(0, 10),
      },
      { onConflict: 'user_id' },
    ),
    'Gamification',
  );

  console.log(
    `  ✔ ${persona.key}: ${rows.units.length} units, ${classTimes.length} classes, ${rows.deadlines.length} assessments, ${rows.todos.length} to-dos, ${rows.events.length} events`,
  );
}

// ---------------------------------------------------------------------------
// Public events: hide the sample events from the migrations, upsert ours.
// ---------------------------------------------------------------------------
const idList = `(${REVIEW_PUBLIC_EVENT_IDS.map((id) => `"${id}"`).join(',')})`;
if (has('--purge-sample-events')) {
  // Founder-approved, review project only: permanently remove the sample
  // events created by the production migration chain. They are invented but
  // name real organisations, which could read as claimed affiliation.
  const purged = await must(
    db.from('public_events').delete().not('id', 'in', idList).select('id'),
    'Purge sample public events',
  );
  console.log(`  ✔ permanently removed ${purged.length} sample campus events from the migrations`);
}
await must(
  db
    .from('public_events')
    .update({ deleted_at: now.toISOString() })
    .is('deleted_at', null)
    .not('id', 'in', idList),
  'Hide sample public events',
);
await must(
  db.from('public_events').upsert(buildPublicEvents(now), { onConflict: 'id' }),
  'Public events',
);
console.log(`  ✔ ${REVIEW_PUBLIC_EVENT_IDS.length} synthetic campus events`);

// Registration stays closed at the database level too.
await must(
  db.from('app_config').update({ value: false }).eq('key', 'signup_enabled'),
  'Close sign-ups (app_config)',
);
console.log('  ✔ app_config.signup_enabled = false');

if (credentials.length) {
  mkdirSync(dirname(credentialsOut), { recursive: true, mode: 0o700 });
  const body = [
    '# Syllabus Sync private review environment: reviewer credentials',
    `# Generated ${now.toISOString()}. Move these to your password manager, then delete this file.`,
    ...credentials.map(([email, password]) => `${email}\t${password}`),
    '',
  ].join('\n');
  writeFileSync(credentialsOut, body, { mode: 0o600 });
  chmodSync(credentialsOut, 0o600);
  console.log(
    `\n🔐 ${credentials.length} new password(s) written to ${credentialsOut} (mode 600). Not printed here.`,
  );
}
console.log('\n✔ Review data seeded.');
