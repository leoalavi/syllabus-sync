# Push notifications: keys, configuration and verification

## Status (1 Dec 2026)

| Piece                                | State                                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Set as Cloudflare Worker secrets (`syllabus-sync-production`, names checked; values are write-only)                                             |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`       | **Missing** from the production build, so browsers can't subscribe and the cron returns 503                                                     |
| Reminder cron                        | Wired: `*/10 * * * *` → `/api/cron/push-reminders` (`cloudflare/worker.js`, `wrangler.jsonc`). Not yet deployed                                 |
| Existing production subscriptions    | **Unknown.** The database connector here has no SQL permission. Check with `.audit-2026-11/migration/precheck.sql` (`push_subscriptions` count) |

## Can the public key be recovered? Yes, from the private key

A VAPID key pair is a P-256 key pair; the public key is the curve point computed from the private key. Recomputing it keeps the existing pair, so any subscriptions made with it stay valid, and nothing is rotated.

**What can't be recovered here:**

- **Cloudflare secrets** can't be read back, by design.
- **The Vercel project's environment** is unavailable while the account email is being recovered.

**Where the private key may be:**

- your password manager;
- the terminal output from when the pair was generated;
- Vercel environment variables, once access is restored.

**Secure method (no value enters chat, Git, shell history or disk):**

```bash
node scripts/derive-vapid-public-key.mjs
```

1. Paste the private key at the hidden prompt.
2. The script prints only `NEXT_PUBLIC_VAPID_PUBLIC_KEY=…`. That's a public value, the same one every browser receives.
3. Add that line to `.env.production.local` (gitignored, mode 600).
4. Rebuild with `scripts/deploy-production.sh`. The build lists "Push notifications: on".
5. Deploy with approval.

The derivation is tested against `web-push`'s own key generation (`tests/api/push-reminders-window-and-keys.test.ts`).

## Only if the private key cannot be found

**Generate a new pair** (`npx web-push generate-vapid-keys`) and replace **both** values:

- `npx wrangler secret put VAPID_PRIVATE_KEY` (hidden prompt);
- the public key in `.env.production.local`.

That's a rotation, so it needs your approval.

**Impact is small:**

- No production build has ever shipped a public key, so subscriptions made from this Worker can't exist.
- Any made in the Vercel era are re-created automatically: on each app load the app compares its subscription's key with the current one, and re-subscribes if they differ (`lib/services/notificationService.ts`).
- Old rows that keep failing are removed after 10 consecutive failures (`lib/server/push.ts`).

## Delivery logic (verified)

| Concern            | Behaviour                                                                                                                                                                                      | Evidence                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Schedule           | Every 10 minutes. Each run looks 10 minutes ahead and 5 minutes back, so a late run leaves no gap                                                                                              | `tests/api/push-reminders-window-and-keys.test.ts`                                       |
| Who gets reminders | Only users with `notifications_enabled` and `push_notifications`, plus the per-type toggle. Timing comes from their preferences                                                                | `app/api/cron/push-reminders/route.ts`                                                   |
| Duplicates         | A delivery row is inserted first as an atomic claim (UNIQUE `reminder_key`); overlapping runs skip it                                                                                          | local-database test, and `tests/api/push-reminders-delivery-dedup.test.ts`               |
| Failure            | The claim is released if nothing was delivered, so a later run retries. `failure_count` counts consecutive failures; 404/410 removes the subscription at once, 10 failures in a row removes it | local-database test (4/4)                                                                |
| Abuse              | `CRON_SECRET` bearer token, compared in constant time. Endpoints are restricted to known push services                                                                                         | `tests/security/cron-secret-timing-safe.test.ts`, `tests/security/push-endpoint.test.ts` |
| Privacy            | The payload (title, unit code, due time) is end-to-end encrypted (`aes128gcm`); the push service can't read it                                                                                 | `lib/server/push.ts`                                                                     |
| Load               | At most 200 users per run; the rest are picked up next run                                                                                                                                     | `tests/api/push-reminders-cron-batch.test.ts`                                            |

## Local end-to-end test

The full cron path runs against the isolated local Supabase: preferences → deadline window → claim → send → bookkeeping. Only the outbound HTTPS call to the browser push service is stubbed.

```bash
set -a; . .audit-2026-11/local-supabase.env; set +a
LOCAL_SUPABASE_URL=$API LOCAL_SUPABASE_SERVICE_ROLE_KEY=$SRV LOCAL_SUPABASE_ANON_KEY=$ANON \
  npx vitest run --config config/vitest/vitest.config.ts tests/local-db
```

**Result (1 Dec 2026): 4/4 push checks pass.**

Real delivery to a phone or browser needs a deployed HTTPS origin and a real browser push service. That's in the manual checklist (`docs/release-checklist.md`).

## Production status and key recovery (3 December 2026)

**Status (read-only check):** production push is **not working yet**.

- `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are set as Worker secrets on `syllabus-sync-production`.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is set nowhere, so browsers can't subscribe (`notificationService.ts` logs a warning) and the server can't sign pushes (`lib/server/push.ts`).
- There is **1** subscription, from 13 Mar 2026 (made on the old Vercel deployment), and **0** reminder deliveries ever.

**Option A: recover the original pair** (keeps that 1 subscription). If the original private key is still available (password manager or old Vercel env), run:

```bash
node scripts/derive-vapid-public-key.mjs
```

It reads the key at a hidden prompt and prints only the public key. Put that in `.env.production.local` as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and redeploy. The Worker secret is left as it is.

**Option B: new pair** (recommended if the original key isn't to hand; costs only that 1 subscription):

1. Dry run. It generates and verifies a pair, and writes nothing:
   ```bash
   node scripts/rotate-vapid-keys.mjs
   ```
2. Install it (needs approval). It verifies the pair matches, pipes the private key into `wrangler secret put VAPID_PRIVATE_KEY` without ever printing it, and writes the public key to `.env.production.local`:
   ```bash
   node scripts/rotate-vapid-keys.mjs --apply
   ```
3. Deploy (needs approval):
   ```bash
   scripts/deploy-production.sh --deploy
   ```
   The old subscription is pruned automatically: the push service answers 404/410 or a key mismatch, and `lib/server/push.ts` deletes the row. The user re-subscribes from Settings, or automatically when push is enabled.

**Real-device test after deploying:**

1. Chrome desktop and Android: Settings → Notifications → enable push, then allow.
2. iOS Safari 16.4+: add to Home Screen first, open from the icon, then enable.
3. Confirm a new row exists in `push_subscriptions` for your user.
4. Create a deadline due in about 20 minutes. The `*/10` cron sends the reminder (see `PUSH_REMINDER_LOOKAHEAD_MINUTES`).
5. Turn push off and on again (resubscribe). Expect exactly one row afterwards.
6. Revoke the permission in the browser. The next send prunes the row.

**Do not:**

- **Don't put the private key anywhere but the Worker secret.**
- **Don't roll the Worker back past a key change:** a rollback doesn't restore secret values.
