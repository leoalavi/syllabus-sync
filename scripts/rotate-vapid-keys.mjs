#!/usr/bin/env node
/**
 * Generate a NEW Web Push (VAPID) key pair for production, only if the
 * original private key can't be recovered (see docs/PUSH_NOTIFICATIONS.md).
 *
 *   node scripts/rotate-vapid-keys.mjs            dry run: checks only, writes nothing
 *   node scripts/rotate-vapid-keys.mjs --apply    sets the Worker secret + writes the public key
 *
 * With --apply (founder approval required):
 *   1. a P-256 key pair is generated in memory;
 *   2. the public key is re-derived from the private key and compared (the
 *      pair is guaranteed to match before anything is written);
 *   3. the PRIVATE key is piped on stdin to
 *      `wrangler secret put VAPID_PRIVATE_KEY --name syllabus-sync-production`.
 *      It is never printed, written to disk, or put on a command line;
 *   4. the PUBLIC key (public by design) is written to .env.production.local
 *      as NEXT_PUBLIC_VAPID_PUBLIC_KEY, ready for the next production build.
 *
 * Effect: subscriptions made with the old public key stop receiving pushes;
 * the app re-subscribes users with the new key the next time they enable push
 * or open the app with push enabled. Production had 1 subscription and 0
 * deliveries on 3 Dec 2026.
 */
import { createECDH, generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');
const WORKER = 'syllabus-sync-production';

export function generateVapidPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const priv = privateKey.export({ format: 'jwk' });
  const pub = publicKey.export({ format: 'jwk' });
  const raw = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pub.x, 'base64url'),
    Buffer.from(pub.y, 'base64url'),
  ]);
  return { privateKey: priv.d, publicKey: raw.toString('base64url') };
}

export function publicKeyFromPrivate(privateKeyB64url) {
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(privateKeyB64url, 'base64url'));
  return ecdh.getPublicKey().toString('base64url');
}

function main() {
  const pair = generateVapidPair();
  if (publicKeyFromPrivate(pair.privateKey) !== pair.publicKey) {
    console.error('✖ generated pair does not match; nothing written');
    process.exit(1);
  }
  console.log('✔ new key pair generated and verified (private key not shown)');
  if (!apply) {
    console.log('Dry run: nothing written. Re-run with --apply (founder approval) to install it.');
    return;
  }

  const put = spawnSync(
    'npx',
    ['wrangler', 'secret', 'put', 'VAPID_PRIVATE_KEY', '--name', WORKER],
    {
      cwd: root,
      input: pair.privateKey,
      stdio: ['pipe', 'ignore', 'inherit'],
    },
  );
  if (put.status !== 0) {
    console.error('✖ wrangler secret put failed; .env.production.local left unchanged');
    process.exit(1);
  }
  console.log(`✔ VAPID_PRIVATE_KEY set on ${WORKER}`);

  const envPath = join(root, '.env.production.local');
  const lines = existsSync(envPath)
    ? readFileSync(envPath, 'utf8')
        .split('\n')
        .filter((l) => !l.startsWith('NEXT_PUBLIC_VAPID_PUBLIC_KEY='))
    : [];
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  lines.push(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${pair.publicKey}`, '');
  writeFileSync(envPath, lines.join('\n'));
  chmodSync(envPath, 0o600);
  console.log('✔ NEXT_PUBLIC_VAPID_PUBLIC_KEY written to .env.production.local');
  console.log(
    'Next: scripts/deploy-production.sh --deploy (approval), then test push on a real device.',
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
