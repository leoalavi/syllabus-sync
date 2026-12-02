#!/usr/bin/env node
// Derive the VAPID public key from an existing VAPID private key.
//
// A VAPID key pair is a P-256 (prime256v1) key pair. The public key is the
// curve point d·G for the private scalar d, so it can always be recomputed
// from the private key. This keeps the existing pair (and every browser
// subscription made with it) instead of generating a new one.
//
// Usage (the private key is typed at a hidden prompt; it is never printed,
// written to disk, passed on the command line or stored in shell history):
//
//   node scripts/derive-vapid-public-key.mjs
//
// Paste the same value that is stored as the VAPID_PRIVATE_KEY secret
// (base64url, 43 characters). The output is the public key only, which is
// public by design: set it as NEXT_PUBLIC_VAPID_PUBLIC_KEY in
// .env.production.local (or wrangler.jsonc vars) and rebuild.

import { createECDH } from 'node:crypto';
import { stdin, stdout, stderr } from 'node:process';

export function derivePublicKey(privateKeyBase64Url) {
  const raw = Buffer.from(privateKeyBase64Url.trim(), 'base64url');
  if (raw.length !== 32) {
    throw new Error(`Expected a 32-byte P-256 private key, got ${raw.length} bytes`);
  }
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(raw); // throws if the scalar is not a valid P-256 key
  return ecdh.getPublicKey(null, 'uncompressed').toString('base64url');
}

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error('Run this in an interactive terminal (stdin must be a TTY).'));
      return;
    }
    stderr.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stderr.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stderr.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain && process.argv.includes('--stdin')) {
  // Non-interactive (used by scripts/deploy-production.sh): private key on
  // stdin, prints only the public key. Exit 1 on an invalid key.
  let input = '';
  stdin.on('data', (d) => (input += d));
  stdin.on('end', () => {
    try {
      stdout.write(derivePublicKey(input));
    } catch {
      process.exit(1);
    }
  });
} else if (isMain) {
  try {
    const privateKey = await readHidden('VAPID private key (hidden): ');
    const publicKey = derivePublicKey(privateKey);
    stdout.write(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}\n`);
  } catch (error) {
    stderr.write(`Could not derive the public key: ${error.message}\n`);
    process.exit(1);
  }
}
