#!/usr/bin/env node
/**
 * Generate a NEW Web Push (VAPID) key pair for production, only if the
 * original private key can't be recovered (see docs/PUSH_NOTIFICATIONS.md).
 *
 *   node scripts/rotate-vapid-keys.mjs            dry run: checks only, writes nothing
 *   node scripts/rotate-vapid-keys.mjs --apply    sets the Worker secret + writes the public key
 *
 * With --apply (founder approval required):
 *   1. a P-256 key pair is generated in memory and checked to match;
 *   2. the PRIVATE key is saved in this Mac's login Keychain (the only
 *      readable copy: Cloudflare secrets can't be read back) and read back to
 *      confirm it;
 *   3. it is piped on stdin to `wrangler secret put VAPID_PRIVATE_KEY`. It is
 *      never printed, written to a file, or put on a command line;
 *   4. the PUBLIC key (public by design) is written to wrangler.jsonc "vars",
 *      so every build path ships it. Commit and deploy that next.
 *
 * Effect: subscriptions made with the old public key stop receiving pushes.
 * Each browser re-subscribes by itself the next time the app is opened there
 * (notificationService.subscribeToPush compares the keys).
 */
import { createECDH, generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apply = process.argv.includes("--apply");
const WORKER = "syllabus-sync-production";
const ACCOUNT_ID =
  process.env.CLOUDFLARE_ACCOUNT_ID || "d630de5216d2cdc67a6497b7fc709ea4";
export const KEYCHAIN_SERVICE = "syllabus-sync-vapid-private";

export function generateVapidPair() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const priv = privateKey.export({ format: "jwk" });
  const pub = publicKey.export({ format: "jwk" });
  const raw = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pub.x, "base64url"),
    Buffer.from(pub.y, "base64url"),
  ]);
  return { privateKey: priv.d, publicKey: raw.toString("base64url") };
}

export function publicKeyFromPrivate(privateKeyB64url) {
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(Buffer.from(privateKeyB64url, "base64url"));
  return ecdh.getPublicKey().toString("base64url");
}

/** Sets NEXT_PUBLIC_VAPID_PUBLIC_KEY in the production (top-level) vars only. */
export function setPublicKeyInConfig(config, publicKey) {
  const line = /("NEXT_PUBLIC_VAPID_PUBLIC_KEY": ")[^"]*(")/;
  const head = config.slice(0, config.indexOf('"env": {'));
  if (!line.test(head))
    throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY not found in wrangler.jsonc");
  return head.replace(line, `$1${publicKey}$2`) + config.slice(head.length);
}

function saveToKeychain(privateKey) {
  // `security -i` reads the command from stdin, so the key is not in argv.
  const run = spawnSync("security", ["-i"], {
    input: `add-generic-password -U -a ${WORKER} -s ${KEYCHAIN_SERVICE} -w "${privateKey}"\n`,
    stdio: ["pipe", "ignore", "ignore"],
  });
  const read = spawnSync(
    "security",
    ["find-generic-password", "-a", WORKER, "-s", KEYCHAIN_SERVICE, "-w"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  return run.status === 0 && read.stdout.trim() === privateKey;
}

function main() {
  const pair = generateVapidPair();
  if (publicKeyFromPrivate(pair.privateKey) !== pair.publicKey) {
    console.error("✖ generated pair does not match; nothing written");
    process.exit(1);
  }
  console.log("✔ new key pair generated and verified (private key not shown)");
  if (!apply) {
    console.log(
      "Dry run: nothing written. Re-run with --apply (founder approval) to install it.",
    );
    return;
  }

  const configPath = join(root, "wrangler.jsonc");
  const config = setPublicKeyInConfig(
    readFileSync(configPath, "utf8"),
    pair.publicKey,
  );

  if (!saveToKeychain(pair.privateKey)) {
    console.error(
      "✖ could not save the private key in the Keychain; Cloudflare left unchanged",
    );
    process.exit(1);
  }
  console.log(
    `✔ private key saved in the login Keychain (${KEYCHAIN_SERVICE})`,
  );

  const put = spawnSync(
    "npx",
    ["wrangler", "secret", "put", "VAPID_PRIVATE_KEY", "--name", WORKER],
    {
      cwd: root,
      env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID },
      input: pair.privateKey,
      stdio: ["pipe", "ignore", "inherit"],
    },
  );
  if (put.status !== 0) {
    console.error(
      "✖ wrangler secret put failed; wrangler.jsonc left unchanged",
    );
    process.exit(1);
  }
  console.log(`✔ VAPID_PRIVATE_KEY set on ${WORKER}`);

  writeFileSync(configPath, config);
  console.log("✔ NEXT_PUBLIC_VAPID_PUBLIC_KEY written to wrangler.jsonc");
  console.log(
    "Next: commit, deploy, then test push on a real device (docs/push-notifications.md).",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
