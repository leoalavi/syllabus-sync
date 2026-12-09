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

**Vercel is retired (9 December 2026).** Nothing runs there. `syllabus-sync.app` redirects to `www` with a Cloudflare Redirect Rule in that zone (308, keeps the path and query). The founder's site `www.leoalavi.dev` is the Cloudflare Worker `portfolio` (a Workers Route), and `leoalavi.dev`, `pouyaalavi.dev` and `www.pouyaalavi.dev` redirect to it the same way. A rollback is a Cloudflare version (section 4); there is no Vercel fallback.

## 2. Checklist

**Founder, now**

- [ ] Save the three Keychain items and copy the backups off the Mac (section 5).
- [ ] Turn on monitoring (section 3), about 30 minutes.
- [ ] Ten-minute smoke test (section 4).
- [ ] Approve the privacy policy and terms (`legal/REVIEW_NOTES.md`).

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

2. **[Cloudflare Web Analytics](https://dash.cloudflare.com/?to=/:account/web-analytics)**: add two sites, `www.syllabus-sync.app` and `sylla.syllabus-sync.app`. Choose the **manual JS snippet**, not automatic. Copy only the 32-character token from each.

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

## 5. Backups

Daily (checked hourly, so a skipped GitHub run is caught), encrypted and kept 90 days, with a test restore each time. Full guide, including how to restore: [`operations/backup-and-recovery.md`](operations/backup-and-recovery.md).

**Do once, or a lost Mac could mean lost backups:** follow "Keep the keys and copies safe" in that guide.

## 6. Credentials

Secrets live in Cloudflare Worker secrets, Supabase Edge Function secrets, GitHub secrets and the founder's Keychain. Never in Git, chat or an `.env` file that's built. To replace one: create the new one, store it, test it, and only then revoke the old one.

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler secret put <NAME> --name syllabus-sync-production
```

Don't replace the VAPID key unless it leaks: that cancels every student's notifications. Supabase's old keys stay disabled.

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
- University material remains in this repository's public Git history.
