# Handover guide

**The one guide and the one checklist** for Syllabus Sync, Sylla and Campus Navigation. Anything older that disagrees with it is out of date. Final state, 11 December 2026: the engineering phase is closed and the products are in maintenance mode.

This repository is public, so credentials, University correspondence and incident records are kept in a private folder on the founder's Mac (`.audit-2026-11/`, start with its `README.md`).

## 1. What runs where

Everything runs on Cloudflare and Supabase. **Vercel is gone**: the projects were deleted on 9 Dec 2026 and the account, its GitHub App and the `_vercel` DNS record by 11 Dec. Nothing depends on it, and a rollback is a Cloudflare version (section 4).

|                      | Address                                                                    | Where                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Syllabus Sync        | https://www.syllabus-sync.app                                              | Cloudflare Worker `syllabus-sync-production`                                                                           |
| Sylla                | https://sylla.syllabus-sync.app                                            | Cloudflare Worker `sylla-production`                                                                                   |
| Campus Navigation    | Not published                                                              | Phone app; Supabase Edge Functions `maps-places`, `maps-routes`, `tfnsw-proxy`                                         |
| Database             |                                                                            | Supabase `cxsqlgvbwtevkkljzolg` (Sydney)                                                                               |
| University review    | `review`, `sylla-review` and `navigation-review` under `syllabus-sync.app` | Three `-review` Workers behind Cloudflare Access; their own database                                                   |
| Information site     | https://info.syllabus-sync.app                                             | Cloudflare Worker `syllabus-sync-info`                                                                                 |
| Astronomy Open Night | https://aon.syllabus-sync.app                                              | Cloudflare Worker `astronomy-open-night`; its Android APK is a release in Raouf's `syllabus-sync-info-site` repository |
| Founder's site       | https://www.leoalavi.dev                                                   | Cloudflare Worker `portfolio`; deploy and rollback in its README                                                       |

Redirects are Cloudflare Redirect Rules (308, keep the path and query): `syllabus-sync.app` → `www`, and `leoalavi.dev`, `pouyaalavi.dev`, `www.pouyaalavi.dev` → `www.leoalavi.dev`. All four domains are registered with Cloudflare Registrar; their email is Cloudflare Email Routing (MX, SPF and DKIM in each zone), and Syllabus Sync's own email is sent by Resend from `send.syllabus-sync.app`. Certificates are Cloudflare's and renew themselves.

Deliberately off: registrations, live AI, visitor analytics, the University's map and content, Campus Navigation's store release, and automatic deployment (Workers Builds).

**Versions on 11 Dec 2026**

| What                       | Version                          | Commit                        |
| -------------------------- | -------------------------------- | ----------------------------- |
| `syllabus-sync-production` | `e3d21994`                       | `syllabus-sync` at this file  |
| `sylla-production`         | `1a8d6068` (new Supabase key)    | `Sylla` `7100312`             |
| Campus Navigation          | Edge Functions as deployed 8 Dec | `campus-navigation` `463a0bf` |
| Review Workers             | Unchanged since 2 Dec            |                               |

## 2. Checklist

**Founder, one sitting (about an hour)**: the list is in section 13.

**Waiting on others**

- [ ] The University's written position: map and overlays, Handbook facts and dates, Unit Guides, disclaimer wording, app-store distribution, student IP, and on-campus promotion.
- [ ] Raouf's answers (`.audit-2026-11/MESSAGE_FOR_RAOUF.md`): his Resend key, the OpenWeather key, how `data/mqUnits2026.csv` was made, and keeping the Astronomy Open Night APK release.
- [ ] Photographers of some Campus Navigation photos (`campus-navigation/docs/ASSET_INVENTORY.md`).

**Only when launching:** sections 8 to 10.

## 3. Monitoring

**On now, all free, none of it sees students' data**

| What                    | How                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sites, database, review | `watch.yml` in the private backups repository (every 4 hours) and `uptime.yml` here (every 30 minutes; GitHub skips many) run `ops/offsite-backup/watch.sh`: health with a real database read, sign-in page, Sylla and its API, both public edge functions, and the review site behind Access. Three tries before failing, so a blip doesn't email. `watch.yml` also reads one row of the review database so it isn't paused |
| Backups                 | GitHub emails a failed run; Syllabus Sync emails if no good backup in 30 hours, and starts one itself after 22 hours (section 5)                                                                                                                                                                                                                                                                                             |
| Scheduled jobs, errors  | [Cloudflare](https://dash.cloudflare.com) → Workers → the Worker → Observability. Error type and place only, never students' text                                                                                                                                                                                                                                                                                            |
| Security                | GitHub Dependabot and secret-scanning alerts on all three repositories                                                                                                                                                                                                                                                                                                                                                       |

**Needs your accounts (section 13, step 4)**: Sentry error reports and Better Stack's 3-minute uptime checks. Both apps are already built for Sentry with no default personal data, no session replay, no tracing, and every event and breadcrumb scrubbed of passwords, tokens, headers, request bodies, Sylla messages and academic data (`lib/observability/sentry-scrub.ts`, `Sylla/components/monitoring`; tested).

**Visitor analytics (Cloudflare Web Analytics) stays off** until the privacy policy that describes it is published; then run `scripts/finish-monitoring.sh --with-analytics`. An old, disabled zone-wide site for `syllabus-sync.app` is listed in Web Analytics; leave it disabled.

## 4. Deploy and roll back

Deploys are by hand, from a clean checkout that matches GitHub, after CI passes. **Keep Cloudflare Workers Builds off**: it once rebuilt the site with old settings and broke it.

```bash
scripts/deploy-production.sh --deploy
```

The same command in the `Sylla` folder deploys Sylla. It builds without server secrets, checks no University files are in the output, records the current version for rollback, then asks you to type `deploy`. To roll back:

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler versions deploy <version>@100% --name syllabus-sync-production -y
```

Versions are listed by `npx wrangler versions list --name syllabus-sync-production`. Never go back past 11 December 2026, 01:01 UTC: older versions carry deleted Supabase keys. A rollback doesn't undo database changes, so back up before any migration.

**Smoke test after a deploy**: the automatic part takes a minute:

```bash
npm run cf:smoke -- https://www.syllabus-sync.app
E2E_BASE_URL=https://www.syllabus-sync.app npm run test:e2e -- e2e/public-and-guards.spec.ts
```

The manual part is in section 13, step 5.

## 5. Backups

Encrypted, off-site, kept 90 days, each one proved by a test restore into a throwaway database. Full guide, including restoring: [`operations/backup-and-recovery.md`](operations/backup-and-recovery.md).

**How they're started.** The private repository `leoalavi/syllabus-sync-backups` has an hourly schedule that backs up when the newest good backup is over 20 hours old. GitHub runs schedules only when it can: in the first two days it ran 3 of about 47 hourly slots. So Syllabus Sync's 10-minute job also starts the workflow (only if due) once the last good backup is over 22 hours old, at most every 6 hours (`lib/server/backup-monitor.ts`). That needs one token, set up once in section 13, step 3; until then it is off and only GitHub's schedule runs.

**Evidence, 11 Dec 2026**: the first automatic backup ran from the schedule on 10 Dec at 05:55 UTC: dump, test restore (33 accounts, 32 tables, 94 policies, 0 errors), encrypted upload kept to 10 Mar 2027, and the success report to Syllabus Sync. The latest backup, after the Supabase key and password change, was run by hand on 11 Dec at 01:25 UTC and also passed. In Actions, a scheduled run shows `schedule`; one started by Syllabus Sync or by hand shows `workflow_dispatch` (Syllabus Sync's are logged as "Backup dispatched" in Cloudflare Observability).

**Alerts**: a failed run emails you (GitHub). No good backup in 30 hours emails you (Syllabus Sync, daily at 03:30 UTC). If that daily check itself stops, the next backup fails and emails you.

## 6. Credentials

Secrets live in Cloudflare Worker secrets, Supabase Edge Function secrets, GitHub secrets and the founder's Keychain and password manager. Never in Git, chat or an `.env` file that's built. To replace one: create the new one, store it, test it, and only then revoke the old one.

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler secret put <NAME> --name syllabus-sync-production
```

- **Supabase**: one secret key, `workers_2026_12`, on both production Workers (as `SUPABASE_SERVICE_ROLE_KEY`) and used by the edge functions. The old `production` and `default` keys are deleted and the legacy JWT keys disabled; never re-enable them. The database password was replaced on 11 Dec 2026 and is in the password manager; nothing in the apps uses it (the CLI asks for it at `supabase db push`). Backups use their own `backup_reader` login (GitHub secret `BACKUP_DB_PASSWORD`). To replace the key again: `scripts/rotate-supabase-credentials.sh` (hidden prompts, checks real database work after each step, resumable with `--from`). The edge functions prefer a secret key named `default`, otherwise any; with one key, that's it.
- **Backup start token** (`BACKUP_DISPATCH_TOKEN` on `syllabus-sync-production`): a fine-grained GitHub token for the backups repository only, with Actions read and write. When it expires, GitHub emails you; run `scripts/setup-backup-dispatch.sh` with a new one. If it stops working, only GitHub's schedule runs and the 30-hour alert still works.
- **VAPID**: don't replace it unless it leaks; that cancels every student's notifications.
- `syllabus-sync-preview` is an old staging Worker holding an old, now-deleted Supabase key and the deleted Upstash address; nothing uses it. Delete it in Cloudflare when convenient.

## 7. If something goes wrong

| Problem                | Do this first                                                                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A site is down         | [Cloudflare](https://www.cloudflarestatus.com) and [Supabase](https://status.supabase.com) status. If it began with a deploy, roll back (section 4)                              |
| Supabase says "paused" | Supabase dashboard → the project → Restore                                                                                                                                       |
| Backup overdue email   | Backups repository → Actions → Backup → Run workflow. Then check the token in section 6                                                                                          |
| Sylla misbehaves       | In the Supabase SQL editor: `update app_config set value = 'false' where key = 'sylla_live_ai';`                                                                                 |
| A key leaks            | Replace it, then revoke it (section 6)                                                                                                                                           |
| Data lost or damaged   | Stop writing to the database. Restore into a **new** project (`operations/backup-and-recovery.md`)                                                                               |
| Personal data exposed  | Stop the exposure, keep the evidence, and get advice promptly on whether the [Notifiable Data Breaches scheme](https://www.oaic.gov.au/privacy/notifiable-data-breaches) applies |

**University review environment**: leave it alone while the University is reviewing. Don't reset its data, change passwords, send codes to the University mailbox or redeploy. It uses its own Supabase project (`hellzfoicjzyibugdfzb`) with synthetic data and its own keys, so production changes don't reach it. Reviewer guide and runbook: `review/`.

## 8. Turning on Sylla's live AI

Needs the founder's approval, a published privacy policy and terms, and Sentry. Then one setting, one deploy and one database switch: "Switching on" in `Sylla/docs/live-ai-requirements.md`. Cloudflare Workers AI (Gemma), free, with a hard daily limit.

## 9. Publishing Campus Navigation

Needs the University's written agreement and paid developer accounts. Steps and phone tests: `campus-navigation/docs/store/STORE_SUBMISSION_CHECKLIST.md`. iOS release builds come from CI (macOS 15); this Mac's Xcode 27.2 can't build iOS with Flutter 3.44 (section 12).

## 10. Opening registrations and launching

Needs the University's written position, published legal pages, and monitoring on. Two switches, both needed:

1. Supabase → Authentication → Sign In / Providers → **Allow new users to sign up**: on.
2. SQL editor: `update app_config set value = 'true'::jsonb where key = 'signup_enabled';`

Then sign up with a spare address by email, and with a spare Google account. Delete both from Settings. To close again, reverse both switches.

Also check at launch: Supabase's and Resend's free limits against expected numbers, and the University map (`PRODUCTION_UNIVERSITY_ASSETS=include` in a deploy, only with written permission and the University's credit wording).

## 11. Ongoing maintenance

No daily work.

| When                       | What                                                                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An alert email             | **Act:** Uptime, Watch or Backup failed; backup overdue; Better Stack; Sentry (new error); a GitHub security alert rated high or critical. One failed Uptime run followed by a pass needs nothing                                                             |
| Every month, 10 minutes    | Merge safe dependency updates (CI must pass). Check Actions shows a successful Backup in the last day. Glance at Supabase, Cloudflare and Resend usage                                                                                                        |
| Every 3 months, 30 minutes | Copy new backups off the Mac and delete copies over 90 days old. Try decrypting one backup                                                                                                                                                                    |
| Every year                 | Renew the domains before they expire (`pouyaalavi.dev` Apr, `syllabus-sync.app` Jul, `leoalavi.dev` Aug 2027): Cloudflare → Domain Registration. Renew the backup start token. Update unit data and academic dates (if permitted). Re-read the privacy policy |

Commit something to this repository at least every 60 days, or GitHub switches off `uptime.yml`'s schedule (Actions → Uptime → Enable). The private backups repository isn't affected.

## 12. Known limits and open exposure

- Free plans: Cloudflare Workers Free (100,000 requests a day; all five cron triggers used), Supabase Free (no support, no automatic backups), GitHub Free (2,000 private Actions minutes a month), Resend Free. Nothing is billed.
- Automatic backups: one scheduled backup has been proved; the Syllabus Sync starter is unit-tested but runs for real only once its token is set and a backup is 22 hours late.
- A restore has been rehearsed into throwaway databases, not onto a new hosted project.
- Email reminders aren't built (the Settings page says so). Push reminders are.
- Legal pages are drafts, in English only; the Vercel history note is on branch `legal/vercel-history-note`.
- Signed-in flows, Google sign-in, real-phone push and Campus Navigation on a real phone are tested by hand only (section 13, step 5).
- Campus Navigation's iOS build fails on this Mac (Xcode 27.2's `lipo` rejects Flutter 3.44's architecture check); it builds in CI on macOS 15.
- No DMARC record on the three email domains (unchanged; mail flows).
- **Public Git history still contains University material**, though none is in the current files or the live sites: in `syllabus-sync`, the review brief and email draft to the University (`docs/review/`), demo email drafts, the University logo and map-scraping scripts; in `campus-navigation`, the University map PDFs, overlays, location guides and exam-site lists (`MAP_Data/`, `MQ_Full.geojson`). Removing them needs a history rewrite and force-push, which hasn't been approved; forks, caches and archives may hold copies regardless.

## 13. Founder's final sitting

In this order. Nothing here reads the clipboard; every secret goes in at a hidden prompt.

1. **Passwords and backup keys (10 min).** Follow "Keep the keys and copies safe" in `operations/backup-and-recovery.md`: copy the Keychain items `syllabus-sync-backup-age`, `syllabus-sync-db-backup` and `syllabus-sync-vapid-private` into your password manager (`open -b com.apple.keychainaccess`).
2. **Backups off the Mac (5 min).** Plug in a USB drive, then `cp -R ~/Documents/Syllabus-Sync-Backups/db-* /Volumes/BACKUP/` (replace `BACKUP` with the drive's name). Keep it apart from the Mac.
3. **Reliable backups (5 min).** Create a token at https://github.com/settings/personal-access-tokens/new: name `syllabus-sync-backup-dispatch`, expiration 1 year, resource owner `leoalavi`, only `leoalavi/syllabus-sync-backups`, Repository permissions → **Actions: Read and write**, nothing else. Then `cd ~/Documents/Projects/Syllabus-Sync && scripts/setup-backup-dispatch.sh` and paste it at the hidden prompt. It proves the token can start the workflow, stores it on the Worker and waits for the test run.
4. **Monitoring (30 min).**
   - [Sentry](https://sentry.io/signup/), free Developer plan, no pay-as-you-go budget. Two projects: `syllabus-sync` (platform **Next.js**) and `sylla` (platform **Browser JavaScript**). Skip the wizards. In each: Settings → **Security & Privacy** → turn on **Prevent Storing of IP Addresses**, leave the data scrubbers on; Settings → **Client Keys (DSN)** → copy the DSN. Alerts → keep the default "new issue" email only.
   - [Better Stack](https://betterstack.com/users/sign-up), free plan, email alerts, 3-minute checks: `https://www.syllabus-sync.app/api/health` (alert when it doesn't contain `"status":"healthy"`), `https://www.syllabus-sync.app/login` and `https://sylla.syllabus-sync.app` (alert when unavailable). Set "confirm after 2 failures" so a blip doesn't email.
   - Then `scripts/finish-monitoring.sh`: paste the two DSNs (hidden), type `deploy` (and Enter, then `keep`) for Syllabus Sync, `deploy` for Sylla. If it stops, resume with `--from syllabus-sync`, `--from sylla` or `--check`. Finish with its one-line console test on each site; each Sentry project should show "monitoring test". Resolve it.
5. **Smoke test (15 min).** On a computer: sign in to Syllabus Sync with your password; sign out; a wrong password gives a clear error. Sign in with Google (an email account must be refused with "please log in with email"). Open Sylla from Syllabus Sync: it knows you're signed in without signing in again, and replies are labelled previews. Add a deadline, reload, delete it. Campus: the map loads and a walking route appears. On your phone, with notifications on: a deadline due in 1 hour 5 minutes with a 1-hour reminder sends one notification within 10 minutes. Campus Navigation debug build on a phone: allow location, search a building, get a route, open nearby stops.
6. **Clipboard incident.** If anything secret was on your clipboard on 9 Dec 2026 when it was sent to HeiGIT (`.audit-2026-11/INCIDENT_2026-12-09_CLIPBOARD.md`), change it. Otherwise nothing to do.
7. **Raouf.** Send `.audit-2026-11/MESSAGE_FOR_RAOUF.md` yourself.
8. **Approvals, when ready.** Privacy policy and terms (`legal/REVIEW_NOTES.md`; merge `legal/vercel-history-note` with them). Live AI, registrations and the store release wait for the University (sections 8 to 10).
