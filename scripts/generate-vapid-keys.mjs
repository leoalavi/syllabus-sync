#!/usr/bin/env node
// Generate a NEW VAPID key pair for push notifications, locally and securely.
//
//   node scripts/generate-vapid-keys.mjs
//
// What it does (nothing leaves this Mac, nothing touches Cloudflare):
//   1. Generates a P-256 key pair with web-push.
//   2. Proves the pair matches, twice:
//        a. recomputes the public key from the private key, and
//        b. signs a real VAPID token with the private key and verifies the
//           signature with the public key (what browsers' push services do).
//   3. Writes ONLY the public key to .env.production.local (gitignored, mode
//      600) as NEXT_PUBLIC_VAPID_PUBLIC_KEY, replacing any earlier value.
//   4. Copies the private key to the macOS clipboard (never printed, never
//      written to disk) so you can paste it straight into your password
//      manager. The clipboard is cleared after 60 seconds.
//
// The private key reaches Cloudflare later, only when you run
// `scripts/deploy-production.sh --deploy`, which asks for it at a hidden
// prompt and uploads it together with the code (see docs/push-notifications.md).

import { createECDH, createPublicKey, createVerify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

const require = createRequire(import.meta.url);
const webpush = require('web-push');
const ENV_FILE = '.env.production.local';

function derivePublicKey(privateKey) {
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
  return ecdh.getPublicKey(null, 'uncompressed').toString('base64url');
}

/** Verify a web-push VAPID JWT (ES256) with the raw public key. */
function verifyVapidJwt(authorizationHeader, publicKey) {
  const jwt = authorizationHeader.match(/^vapid t=([^,]+), k=/)?.[1];
  if (!jwt) return false;
  const [header, payload, signature] = jwt.split('.');
  const raw = Buffer.from(publicKey, 'base64url'); // 0x04 || X || Y
  const key = createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: raw.subarray(1, 33).toString('base64url'),
      y: raw.subarray(33, 65).toString('base64url'),
    },
    format: 'jwk',
  });
  return createVerify('SHA256')
    .update(`${header}.${payload}`)
    .verify({ key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
}

function upsertEnv(name, value) {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8').split('\n') : [];
  const kept = lines.filter((l) => l && !l.startsWith(`${name}=`));
  kept.push(`${name}=${value}`);
  writeFileSync(ENV_FILE, `${kept.join('\n')}\n`, { mode: 0o600 });
  chmodSync(ENV_FILE, 0o600);
}

// --self-test: prove the checks work (including rejecting a mismatched pair)
// without writing any file or touching the clipboard.
if (process.argv.includes('--self-test')) {
  const a = webpush.generateVAPIDKeys();
  const b = webpush.generateVAPIDKeys();
  const sign = (pub, priv) =>
    webpush.getVapidHeaders(
      'https://fcm.googleapis.com',
      'mailto:verify@example.invalid',
      pub,
      priv,
      'aes128gcm',
    ).Authorization;
  const results = {
    matchingPairDerives: derivePublicKey(a.privateKey) === a.publicKey,
    matchingPairSignatureVerifies: verifyVapidJwt(sign(a.publicKey, a.privateKey), a.publicKey),
    mismatchedPairDetectedByDerive: derivePublicKey(b.privateKey) !== a.publicKey,
    mismatchedPairSignatureRejected: !verifyVapidJwt(sign(b.publicKey, b.privateKey), a.publicKey),
  };
  console.log(JSON.stringify(results));
  process.exit(Object.values(results).every(Boolean) ? 0 : 1);
}

const gitIgnored = (() => {
  try {
    execFileSync('git', ['check-ignore', '-q', ENV_FILE]);
    return true;
  } catch {
    return false;
  }
})();
if (!gitIgnored) {
  console.error(`Refusing: ${ENV_FILE} is not ignored by Git.`);
  process.exit(1);
}

const existing =
  existsSync(ENV_FILE) && /^NEXT_PUBLIC_VAPID_PUBLIC_KEY=.+/m.test(readFileSync(ENV_FILE, 'utf8'));
if (existing && stdin.isTTY) {
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(
    `${ENV_FILE} already has a VAPID public key. Replace it? Type "replace": `,
  );
  rl.close();
  if (answer.trim() !== 'replace') {
    console.log('Cancelled. Nothing changed.');
    process.exit(0);
  }
}

const { publicKey, privateKey } = webpush.generateVAPIDKeys();

// Proof 1: the public key is the one the private key produces.
const derivedMatches = derivePublicKey(privateKey) === publicKey;
// Proof 2: a VAPID token signed with the private key verifies with the public key.
const headers = webpush.getVapidHeaders(
  'https://fcm.googleapis.com',
  'mailto:verify@example.invalid',
  publicKey,
  privateKey,
  'aes128gcm',
);
const signatureVerifies = verifyVapidJwt(headers.Authorization, publicKey);

if (!derivedMatches || !signatureVerifies) {
  console.error('Key check FAILED; nothing was written. Run the script again.');
  process.exit(1);
}

upsertEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', publicKey);
execFileSync('pbcopy', { input: privateKey });

console.log('✓ New VAPID key pair generated.');
console.log(
  '✓ Keys match: public key recomputed from the private key, and a signed VAPID token verified.',
);
console.log(`✓ Public key written to ${ENV_FILE} (public by design; shown so you can record it):`);
console.log(`    NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
console.log('✓ Private key copied to the clipboard (not shown, not saved anywhere).');
console.log('  → Paste it into your password manager now, as "Syllabus Sync VAPID private key".');
console.log('  → The clipboard will be cleared in 60 seconds.');

setTimeout(() => {
  execFileSync('pbcopy', { input: '' });
  console.log('✓ Clipboard cleared.');
}, 60_000);
