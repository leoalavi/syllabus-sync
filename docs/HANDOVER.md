# Handover guide

**The one guide and the one checklist** for Syllabus Sync, Sylla and Campus Navigation. Anything older that disagrees with it is out of date. Written 9 December 2026.

This repository is public, so credentials, University correspondence and incident records are kept in a private folder on the founder's Mac (`.audit-2026-11/`, start with its `README.md`).

## 1. What runs where

|                   | Address                                                                    | Where                                                              |
| ----------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Syllabus Sync     | https://www.syllabus-sync.app                                              | Cloudflare Worker `syllabus-sync-production`                       |
| Sylla             | https://sylla.syllabus-sync.app                                            | Cloudflare Worker `sylla-production`                               |
| Campus Navigation | Not published                                                              | Phone app; uses Supabase Edge Functions                            |
| Database          |                                                                            | Supabase `cxsqlgvbwtevkkljzolg` (Sydney)                           |
| University review | `review`, `sylla-review` and `navigation-review` under `syllabus-sync.app` | Three `-review` Workers behind Cloudflare Access; its own database |

Deliberately off: registrations, live AI, the University's map and content, and automatic deployment.

**Vercel is retired (9 December 2026).** Nothing runs there. `syllabus-sync.app` redirects to `www` with a Cloudflare Redirect Rule in that zone (308, keeps the path and query). The founder's site `www.leoalavi.dev` is the Cloudflare Worker `portfolio` (a Workers Route), and `leoalavi.dev`, `pouyaalavi.dev` and `www.pouyaalavi.dev` redirect to it the same way. A rollback is a Cloudflare version (section 4); there is no Vercel fallback. The portfolio's own deploy and rollback steps are in its README (`leoalavi/portfolio`). The Vercel account is empty: `drift`, the last project, was deleted on 9 Dec 2026 (an archive of its compiled public site, not its source, is in `~/Documents/Archives/drift-vercel-snapshot-2026-12-09`), and the `_vercel` DNS record is gone. Only deleting the account itself is left (section 13).

## 2. Checklist

**Founder, now**

- [ ] Save the three Keychain items and copy the backups off the Mac (section 5).
- [ ] Turn on monitoring (section 3), about 30 minutes.
- [ ] Ten-minute smoke test (section 4).
- [ ] Approve the privacy policy and terms (`legal/REVIEW_NOTES.md`). The note that Vercel hosted the sites until 9 Dec 2026 is on branch `legal/vercel-history-note`; merge it when you approve.
- [ ] Replace the Supabase secret key and database password that sat in Vercel: `scripts/rotate-supabase-credentials.sh`, about 25 minutes (section 6).
- [ ] Uninstall the Vercel GitHub App and delete the Vercel account (section 13).

**Waiting on others**

- [ ] The University's written position: map and overlays, Handbook facts and dates, Unit Guides, disclaimer wording, app-store distribution, student IP, and on-campus promotion.
- [ ] Photographers of some Campus Navigation photos (`campus-navigation/docs/ASSET_INVENTORY.md`).
- [ ] How and when `data/mqUnits2026.csv` was made (`data-sources.md`).

**Only when launching:** sections 8 to 10.

## 3. Monitoring

**Already on**

| What                   | How                                                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Are the sites up?      | `uptime.yml` here asks for every 30 minutes, but GitHub skips many. `watch.yml` in the private backups repository runs every 4 hours. Failures email you |
| Backups                | An email if one fails or is missed (`operations/backup-and-recovery.md`)                                                                                 |
| Server errors and jobs | [Cloudflare](https://dash.cloudflare.com) → Workers → the Worker → Observability. Error type and place only, never students' text                        |

**Turn on the rest, in one sitting.** All free. Have a text editor open for the four values; they aren't passwords, but don't post them.

1. **[Sentry](https://sentry.io/signup/)**: sign up for the free Developer plan. Create two projects:
   - `syllabus-sync`, platform **Next.js**;
   - `sylla`, platform **Browser JavaScript**.

   Skip the install wizard. In each project's Settings: **Client Keys (DSN)** → copy the DSN. **Security & Privacy** → turn on **Prevent Storing of IP Addresses**; leave the scrubbers on. Add no pay-as-you-go budget.

2. **[Cloudflare Web Analytics](https://dash.cloudflare.com/?to=/:account/web-analytics)**: add two sites, `www.syllabus-sync.app` and `sylla.syllabus-sync.app`. Choose the **manual JS snippet**, not automatic. Copy only the 32-character token from each. (An older, disabled `syllabus-sync.app` site from automatic setup is already listed there; leave it disabled, or the script would be injected twice.)

3. **[Better Stack](https://betterstack.com/users/sign-up)** (free uptime checks every 3 minutes, which find an outage far sooner than GitHub). Create three monitors, with email alerts:

   | Address                                    | Alert when                                    |
   | ------------------------------------------ | --------------------------------------------- |
   | `https://www.syllabus-sync.app/api/health` | the page doesn't contain `"status":"healthy"` |
   | `https://www.syllabus-sync.app/login`      | it becomes unavailable                        |
   | `https://sylla.syllabus-sync.app`          | it becomes unavailable                        |

4. Run this. It asks for the four values, deploys both apps and checks them:

   ```bash
   cd ~/Documents/Projects/Syllabus-Sync && scripts/finish-monitoring.sh
   ```

   Its last message is a one-line test to paste into each site's browser console. If a value is rejected, run it again. If the privacy policy is still a draft, nothing else needs changing: section 6 already describes both services.

## 4. Deploy and roll back

Deploys are by hand. **Keep Cloudflare Workers Builds off**: it once rebuilt the site with old settings and broke it. CI must pass first.

```bash
scripts/deploy-production.sh --deploy
```

The same command in the `Sylla` folder deploys Sylla. To roll back:

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler versions deploy <version>@100% --name syllabus-sync-production -y
```

Versions are listed by `npx wrangler versions list --name syllabus-sync-production`. Never go back past 8 December 2026, 01:39 UTC: older versions carry revoked keys. A rollback doesn't undo database changes, so back up before any migration.

**Smoke test (ten minutes, after a deploy)**

1. Sign in with your own account. Sign out, and try a wrong password: a clear error, not a blank failure.
2. Add a deadline, reload, and delete it.
3. Campus: the map loads, and a walking route appears.
4. Open Sylla: it knows you're signed in, and replies are labelled as previews.
5. `/privacy` and `/terms` open.
6. On your phone, with notifications on: a deadline due in 1 hour 5 minutes with a 1-hour reminder sends one notification within 10 minutes.
7. Sign in with Google (the account you signed up with by Google, if any); an email account must be refused with "please log in with email".
8. Campus Navigation on a real phone (debug build): allow location, search a building, get a walking and a driving route, open nearby stops and see live departures, and open a `mqnav://` link from Notes.

The automatic part takes a minute: `npm run cf:smoke -- https://www.syllabus-sync.app`, then `E2E_BASE_URL=https://www.syllabus-sync.app npm run test:e2e -- e2e/public-and-guards.spec.ts`. The signed-in E2E suite (`e2e/authenticated.spec.ts`) needs a disposable, verified test account in `E2E_EMAIL` and `E2E_PASSWORD`.

## 5. Backups

Daily (checked hourly, so a skipped GitHub run is caught), encrypted and kept 90 days, with a test restore each time. **To check:** the backups repository → Actions → Backup should show a `schedule` run each hour, with a real backup about once a day. As of 9 Dec 2026, 08:00 UTC, GitHub had never started Backup's schedule in this new repository (Watch's had run once). The workflow, its cron line and Actions settings are correct, so this is GitHub's best-effort scheduling, not a fault. The last good backup was 01:42 UTC (by hand); the rotation script runs one more. If no `schedule` run appears by 11 Dec, run Backup by hand from that page and keep checking weekly. The Cloudflare check emails you if a backup is more than 30 hours old. Full guide, including how to restore: [`operations/backup-and-recovery.md`](operations/backup-and-recovery.md).

**Do once, or a lost Mac could mean lost backups:** follow "Keep the keys and copies safe" in that guide.

## 6. Credentials

Secrets live in Cloudflare Worker secrets, Supabase Edge Function secrets, GitHub secrets and the founder's Keychain. Never in Git, chat or an `.env` file that's built. To replace one: create the new one, store it, test it, and only then revoke the old one.

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler secret put <NAME> --name syllabus-sync-production
```

Don't replace the VAPID key unless it leaks: that cancels every student's notifications. Supabase's old keys stay disabled.

**Supabase secret key and database password.** One guided run, about 25 minutes:

```bash
cd ~/Documents/Projects/Syllabus-Sync && scripts/rotate-supabase-credentials.sh
```

It asks for two things, both at hidden prompts: the new secret key (you create `workers_2026_12` in the dashboard when told) and, after you reset the database password and save it in your password manager, that saved password, to prove the saved copy works. In between it tells you when to delete the old `production` and `default` keys. After each change it checks real database work, not just a status page: Syllabus Sync's health check and its next 10-minute scheduled job, a Sylla chat (a quota write) and Campus Navigation's place search (a rate-limit write that fails closed). At the end it runs a full backup to prove `backup_reader` still connects. It never touches the publishable key, the JWT signing keys, `backup_reader` or the review project. If a run stops, fix the cause and resume with `--from <step>`.

Why this order: the Workers hold the key as `SUPABASE_SERVICE_ROLE_KEY`; the edge functions read every secret key and prefer the one named `default`, otherwise any other. Deleting `production` and then `default` leaves the new key as the only one, so they must use it. If place search fails after that, create a secret key named `default` (picked up without a redeploy).

Nothing in the apps uses the database (`postgres`) password, so resetting it causes no downtime; the Supabase CLI asks for it at the next `supabase db push`. It can't be undone, so save the new one first.

`syllabus-sync-preview` is an old staging Worker that still holds an old Supabase key and the deleted Upstash address; nothing uses it. Delete it in Cloudflare when convenient.

## 7. If something goes wrong

| Problem                | Do this first                                                                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A site is down         | [Cloudflare](https://www.cloudflarestatus.com) and [Supabase](https://status.supabase.com) status. If it began with a deploy, roll back                                          |
| Supabase says "paused" | Supabase dashboard → the project → Restore                                                                                                                                       |
| Sylla misbehaves       | In the Supabase SQL editor: `update app_config set value = 'false' where key = 'sylla_live_ai';`                                                                                 |
| A key leaks            | Replace it, then revoke it (section 6)                                                                                                                                           |
| Data lost or damaged   | Stop writing to the database. Restore into a **new** project                                                                                                                     |
| Personal data exposed  | Stop the exposure, keep the evidence, and get advice promptly on whether the [Notifiable Data Breaches scheme](https://www.oaic.gov.au/privacy/notifiable-data-breaches) applies |

**University review environment:** leave it alone while the University is reviewing. Don't reset its data, change passwords or redeploy. `watch.yml` reads one row every 4 hours so Supabase doesn't pause it. Runbook: `review/SETUP_RUNBOOK.md`.

## 8. Turning on Sylla's live AI

Needs the founder's approval, a published privacy policy and terms, and monitoring. Then one setting, one deploy and one database switch: "Switching on" in `Sylla/docs/live-ai-requirements.md`. Free, with a hard daily limit.

## 9. Publishing Campus Navigation

Needs the University's written agreement and paid developer accounts. Steps and phone tests: `campus-navigation/docs/store/STORE_SUBMISSION_CHECKLIST.md`.

## 10. Opening registrations and launching

Needs the University's written position, published legal pages, and sections 3 to 5 done. Two switches, both needed:

1. Supabase → Authentication → Sign In / Providers → **Allow new users to sign up**: on.
2. SQL editor: `update app_config set value = 'true'::jsonb where key = 'signup_enabled';`

Then sign up with a spare address by email, and with a spare Google account. Delete both from Settings. To close again, reverse both switches.

Also check at launch: Supabase's and Resend's free limits against expected numbers, and the University map (`PRODUCTION_UNIVERSITY_ASSETS=include` in a deploy, only with written permission and the University's credit wording).

## 11. Ongoing maintenance

No daily work.

| When                       | What                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An alert email             | **Act:** Uptime, Watch or Backup failed; backup overdue; Better Stack; Sentry (new error); a GitHub security alert rated high or critical. One failed Uptime run followed by a pass needs nothing |
| Every month, 10 minutes    | Merge safe dependency updates. Check the last backup is green. Glance at Supabase, Cloudflare and Resend usage                                                                                    |
| Every 3 months, 30 minutes | Delete local backups over 90 days old. Try decrypting one backup                                                                                                                                  |
| Every year                 | Renew the domain. Update unit data and academic dates (if permitted). Re-read the privacy policy                                                                                                  |

Commit something to this repository at least every 60 days, or GitHub switches off `uptime.yml`'s schedule (Actions → Uptime → Enable). `watch.yml` isn't affected.

## 12. Known limits

- Free plans: no Supabase support or automatic backups, and all five Cloudflare scheduled jobs are used.
- A restore has been rehearsed locally, not onto a new hosted project.
- Email reminders aren't built (the Settings page says so). Push reminders are.
- Legal pages are drafts, in English only.
- Real-phone tests of push and Campus Navigation haven't been done.
- Campus Navigation's iOS build fails on this Mac (Xcode 27.2's `lipo` rejects Flutter 3.44's architecture check); it builds in CI on macOS 15. Upgrade Flutter before building iOS locally.
- Free plans in use: Cloudflare Workers Free (100,000 requests a day; about 1,350 by 08:00 UTC on 9 Dec), Supabase Free, GitHub Free (2,000 private Actions minutes a month), Resend Free. Nothing is billed; an upgrade is needed only past those limits.

## 13. Deleting the Vercel account

Done already: `drift` and all its deployments deleted (9 Dec 2026), and the `_vercel` TXT record removed from `pouyaalavi.dev`. The account now has no projects, deployments, environment variables, deploy hooks, integrations, storage, webhooks, payment method or other members. The three domains it lists are only references; they're registered and served by Cloudflare and are unaffected. An unused $5 AI Gateway credit is lost on deletion.

1. GitHub → Settings → Applications → Installed GitHub Apps → **Vercel** → Configure → Uninstall. Do the same under any organisation that lists it.
2. Vercel → (avatar) → Account Settings → scroll to **Delete Account** → follow the prompts. This also deletes the Perky Coders team.
3. Afterwards check `https://www.syllabus-sync.app`, `https://sylla.syllabus-sync.app` and `https://www.leoalavi.dev` still load, and that email to your domains still arrives.
