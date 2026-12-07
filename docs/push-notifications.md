# Push notifications: keys, configuration and verification

## Status (7 Dec 2026)

The original private key could not be recovered, so the pair was replaced with the founder's approval.

| Piece                          | State                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `wrangler.jsonc` vars (public by design), so every build path ships it                                                                                   |
| `VAPID_PRIVATE_KEY`            | Cloudflare Worker secret, plus one readable copy in the founder's macOS login Keychain                                                                   |
| Subscriptions at rotation      | 1 (13 Mar 2026, old key, kept). It re-subscribes when its owner next opens the app; if not, it's removed after 10 failed sends                           |
| Delivery                       | The new pair delivered a real push through Mozilla's service, and `web-push` did so from the Workers runtime. A real device test is still needed (below) |

## Recover the private key

It can't be read back from Cloudflare. The Keychain copy is the only one, so **also save it in your password manager**: Keychain Access → login → `syllabus-sync-vapid-private` → Show password.

To put it back on the Worker without printing it:

```bash
security find-generic-password -a syllabus-sync-production -s syllabus-sync-vapid-private -w | tr -d '\n' | npx wrangler secret put VAPID_PRIVATE_KEY --name syllabus-sync-production
```

## Rotate the key

Rotate only if the private key leaks or is lost: every browser has to re-subscribe.

1. Dry run, which writes nothing: `node scripts/rotate-vapid-keys.mjs`
2. Rotate (founder approval): `node scripts/rotate-vapid-keys.mjs --apply`. It saves the private key to the Keychain, sets the Worker secret and updates `wrangler.jsonc`.
3. Commit, deploy straight away (pushes fail between steps 2 and 3), then run the device test below.

**Re-subscribing is automatic.** On each app load with push on, the browser compares its subscription's key with the current one and replaces it if they differ (`lib/services/notificationService.ts`). Rejected sends (401/403) don't delete a subscription at once, so a mistake here can't wipe them all (`lib/server/push.ts`).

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
