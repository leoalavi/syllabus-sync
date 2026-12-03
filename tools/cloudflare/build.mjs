#!/usr/bin/env node
/**
 * Cloudflare/OpenNext build with version-skew protection.
 *
 * Every deploy replaces the app's JS/CSS chunks. Without a deployment ID, a tab
 * opened before the deploy keeps navigating client-side with the old code and
 * fails when it requests chunks or page data that no longer exist (errors when
 * switching tabs). With NEXT_DEPLOYMENT_ID set, Next.js detects the version
 * mismatch on navigation and does a full reload instead. Vercel sets this
 * automatically; on Cloudflare we set it here, once per build, so every part of
 * the build shares the same value.
 *
 * An explicit NEXT_DEPLOYMENT_ID in the environment wins (for CI or reproducible builds).
 *
 * It also passes the NEXT_PUBLIC_* values from wrangler.jsonc "vars" into the
 * build. Wrangler vars only exist at runtime, but Next.js compiles NEXT_PUBLIC_*
 * values into the browser bundle at build time; without this, a deploy that
 * forgot to export them shipped a bundle without them (e.g. the shared Sylla
 * login cookie domain). Values already in the environment win.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Parse JSONC: drop comments outside strings and trailing commas. */
function parseJsonc(text) {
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
    } else if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      out += ch;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

// CLOUDFLARE_ENV selects a wrangler environment (the same variable wrangler
// itself honours), e.g. CLOUDFLARE_ENV=review for the private University
// review Worker. Unset means production, exactly as before.
const cloudflareEnv = process.env.CLOUDFLARE_ENV?.trim() || '';

function publicVarsFromWrangler() {
  const config = parseJsonc(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8'));
  const scope = cloudflareEnv ? config.env?.[cloudflareEnv] : config;
  if (!scope) {
    console.error(`[cf:build] wrangler.jsonc has no env "${cloudflareEnv}".`);
    process.exit(1);
  }
  // Environment vars are not inherited by wrangler, so neither are they here.
  const vars = scope.vars ?? {};
  const placeholders = Object.entries(vars)
    // Only build inputs are checked here; runtime-only placeholders (ACCESS_*)
    // are refused by scripts/review/build-review.sh before any deploy.
    .filter(
      ([key, value]) =>
        key.startsWith('NEXT_PUBLIC_') && typeof value === 'string' && value.includes('REPLACE_ME'),
    )
    .map(([key]) => key);
  if (placeholders.length) {
    console.error(
      `[cf:build] wrangler.jsonc${cloudflareEnv ? ` env.${cloudflareEnv}` : ''} still has placeholder values: ${placeholders.join(', ')}`,
    );
    process.exit(1);
  }
  return Object.fromEntries(
    Object.entries(vars).filter(
      ([key, value]) => key.startsWith('NEXT_PUBLIC_') && typeof value === 'string',
    ),
  );
}

// Same recursion guard as check-build-env.mjs: refuse to start a Cloudflare
// build from inside one (that shape previously hung a deploy for ~27 minutes).
if (process.env.SS_CF_BUILD_ACTIVE === '1') {
  console.error('[cf:build] Recursive Cloudflare build detected; aborting.');
  process.exit(1);
}

function shortSha() {
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'nogit';
  }
}

const deploymentId =
  process.env.NEXT_DEPLOYMENT_ID?.trim() || `${shortSha()}-${Date.now().toString(36)}`;

// Sent as a header and a query parameter, so keep it URL- and header-safe.
if (!/^[A-Za-z0-9_-]{1,64}$/.test(deploymentId)) {
  console.error(`[cf:build] Invalid NEXT_DEPLOYMENT_ID: ${JSON.stringify(deploymentId)}`);
  process.exit(1);
}

console.log(`[cf:build] NEXT_DEPLOYMENT_ID=${deploymentId}`);

const fromWrangler = {};
for (const [key, value] of Object.entries(publicVarsFromWrangler())) {
  if (process.env[key] === undefined) fromWrangler[key] = value;
}
const passed = Object.keys(fromWrangler);
console.log(
  `[cf:build] NEXT_PUBLIC_* from wrangler.jsonc: ${passed.length ? passed.join(', ') : '(none; all set in env)'}`,
);

// Validate against the same values the build will see, so the checker does not
// report wrangler.jsonc values as "not set". SS_CF_BUILD_ACTIVE is left out on
// purpose: the checker treats it as "already inside a build" and aborts.
const checkEnv = { ...fromWrangler, ...process.env, NEXT_DEPLOYMENT_ID: deploymentId };
const check = spawnSync(
  process.execPath,
  [fileURLToPath(new URL('./check-build-env.mjs', import.meta.url))],
  { stdio: 'inherit', env: checkEnv },
);
if (check.status !== 0) process.exit(check.status ?? 1);

const result = spawnSync('npx', ['opennextjs-cloudflare', 'build'], {
  stdio: 'inherit',
  env: { ...checkEnv, SS_CF_BUILD_ACTIVE: '1' },
});

if (result.status !== 0) process.exit(result.status ?? 1);

// OpenNext bundles .env* values into the Worker script; keep NEXT_PUBLIC_* only.
// Server values come from Worker secrets/vars (see strip-bundled-env.mjs).
const strip = spawnSync(
  process.execPath,
  [
    fileURLToPath(new URL('./strip-bundled-env.mjs', import.meta.url)),
    '.open-next/cloudflare/next-env.mjs',
  ],
  { stdio: 'inherit' },
);
if (strip.status !== 0) process.exit(strip.status ?? 1);

// University-owned assets (3 Dec 2026). Every Cloudflare build withholds the
// University campus map, its overlays and the unconfirmed campus photo, so no
// deploy path can publish them by accident. Only an explicit
// PRODUCTION_UNIVERSITY_ASSETS=include (with the University's written
// permission) keeps them. Originals stay untouched in public/.
if ((process.env.PRODUCTION_UNIVERSITY_ASSETS || 'withhold').trim() !== 'include') {
  rmSync('.open-next/assets/maps', { recursive: true, force: true });
  const photo = '.open-next/assets/images/login-bg.png';
  if (existsSync(photo)) {
    copyFileSync(
      fileURLToPath(new URL('../../scripts/review/assets/neutral-campus-bg.png', import.meta.url)),
      photo,
    );
  }
  console.log(
    '[cf:build] University map, overlays and campus photo withheld from the build output',
  );
}
process.exit(0);
