# Handover guide

**The one guide and the one checklist** for Syllabus Sync, Sylla and Campus Navigation. Anything older that disagrees with it is out of date. Final state, 28 December 2026: active development is closed and the products are in maintenance mode.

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

Redirects are Cloudflare Redirect Rules (308, keep the path and query): `syllabus-sync.app` → `www`, and `leoalavi.dev`, `pouyaalavi.dev`, `www.pouyaalavi.dev` → `www.leoalavi.dev`. All four domains are registered with Cloudflare Registrar; their email is Cloudflare Email Routing (MX, SPF and DKIM in each zone), and Syllabus Sync's own email is sent by Resend from `send.syllabus-sync.app`.

Addresses at `syllabus-sync.app` (Email Routing, forwarding only): `leo@` is the primary project address (added 20 Dec 2026) and `pouya@` is kept as a legacy alias. Both forward to `leo.alavi.dev@gmail.com` (verified destination; switched from `pouyaalavi1378@gmail.com` on 20 Dec 2026 and tested end to end from an outside Outlook sender). Gmail may file forwarded mail as spam until it is marked "Not spam". `raouf@` points at an address that was never verified, so it delivers nothing. The catch-all is off. Public contact pages, legal pages and the backup alert still use `leo@leoalavi.dev` (`APP_CONFIG.contactEmail` in `lib/config.ts`). Certificates are Cloudflare's and renew themselves.

Deliberately off: registrations, live AI, visitor analytics, the University's map and content, Campus Navigation's store release, and automatic deployment (Workers Builds).

**Versions on 28 Dec 2026**

| What                       | Version                                                     | Commit                                                                     |
| -------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| `syllabus-sync-production` | `f0fe7896`                                                  | `syllabus-sync` `ea5bea13`                                                 |
| `sylla-production`         | `75d37abe`                                                  | `Sylla` `24fd5d0`                                                          |
| `syllabus-sync-info`       | `e92fbdd3`                                                  | `syllabus-sync-info-site` `130d7c8`                                        |
| `astronomy-open-night`     | `120dbfb3` (web build 1.0.0+6)                              | `MQ-Astronomy-Open-Night-2026` `382e1dc`, deployed from the info-site repo |
| `portfolio`                | `111c21e9`                                                  | `portfolio` `22ec068`                                                      |
| Campus Navigation          | Edge Functions as deployed 8 Dec; app 1.0.0+1, not released | `campus-navigation` `463a0bf`                                              |
| Review Workers             | Unchanged since 2 Dec                                       |                                                                            |

To roll back any of these, deploy the version that was live before it (`npx wrangler versions list --name <worker>`, then `versions deploy <version>@100%`). Before the 28 Dec form fix, Syllabus Sync ran `206461d6`. Last good versions before the 23 Dec changes: `6ddb8d0e` (Syllabus Sync), `71017c0d` (Sylla), `0d6c30ff` (information site) and `d6f5fcbc` (portfolio). Never use portfolio `18a16887`: it returned errors on about 1 request in 8. Don't roll Astronomy Open Night back to `da937851`: it was a dashboard upload without the single-page fallback, so reloading an app page such as `/program` returned 404.

**Page cache (portfolio and information site).** Their pages are prerendered and served from a static cache (`open-next.config.ts`). Before 23 Dec every visit re-rendered them, and bursts or cancelled requests could return 500 or 503. Deploy them only with `npm run cf:deploy`, which uploads the cache; plain `wrangler deploy` doesn't.

**Last full check, 23 Dec 2026** (rows without a date were last done on 16 Dec)

| Passed                                                                 | How                                                                                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Public pages, guards, phone layouts                                    | 9 smoke checks and 51 browser tests against the live site, 23 Dec                                                      |
| Signed-in pages, sign-in, wrong password, sign-out, console errors     | 21 browser tests on a local copy with a local database (CI skips these: they need a test account)                      |
| Walking, driving and transit routes; OpenRouteService; live departures | Real requests to the live functions; requests without our key are refused (401)                                        |
| Sylla preview chat, live AI off                                        | Live requests, 23 Dec                                                                                                  |
| Sylla and Campus Navigation                                            | 266 and 806 tests, 23 Dec; CI builds Android, iOS and web                                                              |
| Information site and Astronomy Open Night                              | 57 unit and 59 browser tests (info), 23 Dec; 1,751 tests and 22 browser tests (AON), 21 Dec                            |
| Accessibility, console errors, layout                                  | Public pages of the portfolio, information site, Syllabus Sync and Sylla at three widths, light and dark, live, 23 Dec |
| Bursts of requests                                                     | No errors on those four sites, 23 Dec                                                                                  |
| Search: sitemaps, canonicals, links                                    | 27 sitemap URLs, 33 assets and 89 links on the four public sites, 21 Dec                                               |
| Review sites                                                           | All paths behind Cloudflare Access, 23 Dec; only the founder's and the University reviewer's addresses                 |

Not tested on the live site since the 11 Dec key change: a real sign-in (the last was 8 Dec), Google sign-in past Google's page, a real push notification, and Campus Navigation on a physical phone.

## 2. Checklist

**Founder:** section 13.

**Waiting on others**

- [ ] The University's written position: map and overlays, Handbook facts and dates, Unit Guides, disclaimer wording, app-store distribution, student IP, and on-campus promotion.
- [ ] Photographers of some Campus Navigation photos (`campus-navigation/docs/ASSET_INVENTORY.md`).
- [ ] Raouf: confirm ownership of the Google sign-in client and the early-2026 Google keys (sections 6 and 12). Nothing needs changing for the sites to keep working.

**Only when launching:** sections 8 to 10.

## 3. Monitoring

**On now, all free, none of it sees students' data**

| What                    | How                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sites, database, review | `watch.yml` in the private backups repository (every 4 hours) and `uptime.yml` here (every 30 minutes; GitHub skips many) run `ops/offsite-backup/watch.sh`: health with a real database read, sign-in page, Sylla and its API, both public edge functions, and the review site behind Access. Three tries before failing, so a blip doesn't email. `watch.yml` also reads one row of the review database so it isn't paused |
| Backups                 | GitHub emails a failed run; Syllabus Sync emails if no good backup in 30 hours, and starts one itself after 22 hours (section 5)                                                                                                                                                                                                                                                                                             |
| Scheduled jobs, errors  | [Cloudflare](https://dash.cloudflare.com) → Workers → the Worker → Observability. Error type and place only, never students' text                                                                                                                                                                                                                                                                                            |
| Security                | GitHub Dependabot and secret-scanning alerts on all three repositories                                                                                                                                                                                                                                                                                                                                                       |

**Better Stack** (free plan, founder's account, email to the founder only) checks three pages every 3 minutes. `www.syllabus-sync.app/login` and `sylla.syllabus-sync.app` alert when they're unavailable. `www.syllabus-sync.app/api/health` alerts when the page **contains** `degraded`, because it answers 200 with that word when the database is down. Tested on 16 Dec: with the keyword briefly set to a word on the page (`healthy`), an incident opened within seconds and the email arrived; it was then set back to `degraded`. That incident is a test. Checked again on 28 Dec: all three were Up, the 16 Dec test was the health monitor's only incident, and a Better Stack test alert reached the founder's Gmail inbox. If the whole site is down, the sign-in page monitor is the one that alerts.

**Sentry stays off** (founder's decision, 16 Dec 2026); Cloudflare Observability already records server errors. Both apps are built for it, with every event scrubbed (`lib/observability/sentry-scrub.ts`, `Sylla/components/monitoring`), but no project address (DSN) is saved or deployed. It's required before live AI or a public launch. To turn it on, create a Next.js project `syllabus-sync` and a Browser JavaScript project `sylla` on Sentry's free plan, turn on **Prevent Storing of IP Addresses** in each, and run `scripts/finish-monitoring.sh`.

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

By hand: sign in, add a deadline, reload, delete it. Open Sylla: it knows you're signed in. Sign out: Sylla is signed out too.

### The information site's two repositories

Since 28 Dec 2026 the founder has a fork, `leoalavi/syllabus-sync-info-site`, of Raouf's `Raoof128/syllabus-sync-info-site`. Raouf's stays the shared original. In the local folder (`syllabus-sync-info-site/`), `origin` is the fork, `upstream` is Raouf's, and `main` tracks the fork. The live site is still deployed by hand from that folder (`npm run cf:deploy`), so neither repository deploys anything by itself.

Bring Raouf's changes into the fork before starting work:

```bash
git switch main && git fetch upstream && git merge --ff-only upstream/main && git push origin main
```

If `--ff-only` refuses, the two have diverged: run `git merge upstream/main` and resolve any conflicts. Never force-push. To send work to Raouf, push a branch to `origin` and open a pull request into `Raoof128/syllabus-sync-info-site`.

**Keep Raouf's repository and its releases**: the Astronomy Open Night Android download links to a file there, and a fork doesn't copy releases.

## 5. Backups

Encrypted, kept 90 days in the private repository `leoalavi/syllabus-sync-backups`, each proved by a test restore into a throwaway database before it's encrypted. They run on GitHub and Cloudflare, so **the founder's Mac can be off**. Full guide, including restoring: [`operations/backup-and-recovery.md`](operations/backup-and-recovery.md).

**How they're started.** GitHub checks when it can (every few hours in practice) and backs up when the newest good backup is over 20 hours old. If the newest is over 22 hours old, Syllabus Sync's 10-minute job starts the same workflow, at most every 6 hours (`lib/server/backup-monitor.ts`).

**Evidence, December 2026**

- **Newest checked, 28 Dec 03:12 UTC** (kept to 28 Mar 2027): downloaded, checksum matched GitHub's, the founder's key opened it, and it restored into a throwaway database with no network: 33 accounts, 32 tables, 94 policies, row-level security on all 32 tables, 0 errors. Good backups ran every day from 24 to 28 Dec.
- **22 Dec:** 33 accounts, 32 tables and 94 policies restored with 0 errors, encrypted, kept to 22 Mar 2027. On 23 Dec it was downloaded, its checksum matched GitHub's, the founder's key opened it, and it restored into a throwaway database with no network: the same counts, 0 errors, row-level security on all 32 tables. Every copy was then deleted.
- **Automatic (GitHub's schedule):** good backups on 10, 12, 13, 14 and 15 Dec, 20 to 32 hours apart.
- **By hand:** 11 Dec, and 16 Dec at 10:35 UTC (started by the token test): 33 accounts, 32 tables and 94 policies restored with 0 errors, uploaded, kept to 16 Mar 2027, and reported to Syllabus Sync.
- **Started by Syllabus Sync: verified 17 Dec 2026.** With the newest backup 22 hours old, the 10-minute job started the workflow at 08:40:29 UTC (`backup_last_dispatch`). GitHub's run began 3 seconds later and the backup succeeded at 08:41:54. Nothing was changed to trigger it. It started another on 19 Dec. GitHub shows the founder as the starter, because the token is the founder's.

**Alerts:** a failed run emails you (GitHub). No good backup in 30 hours emails you (Syllabus Sync, daily at 03:30 UTC). If that daily check itself stops, the next backup fails and emails you.

**Cost:** none. About 5 MB of 500 MB, and under 300 of 2,000 minutes a month.

**Not backed up:** profile photos (one file), Worker and Edge Function secrets, Supabase sign-in settings, Cloudflare DNS and Access. How to recover each: the guide, "Not in any backup". The University review database isn't backed up either; its data is synthetic and can be seeded again.

**Nothing recurring is kept on the Mac**, and no local automation exists. The old folder `~/Documents/Syllabus-Sync-Backups` no longer exists; every off-site backup is still on GitHub.

## 6. Credentials

Secrets live in Cloudflare Worker secrets, Supabase Edge Function secrets, GitHub secrets and the founder's Keychain and password manager. Never in Git, chat or an `.env` file that's built. To replace one: create the new one, store it, test it, and only then revoke the old one.

```bash
CLOUDFLARE_ACCOUNT_ID=d630de5216d2cdc67a6497b7fc709ea4 npx wrangler secret put <NAME> --name syllabus-sync-production
```

- **Supabase**: one secret key, `workers_2026_12`, on both production Workers (as `SUPABASE_SERVICE_ROLE_KEY`) and used by the edge functions. The old `production` and `default` keys are deleted and the legacy JWT keys disabled; never re-enable them. The database password was replaced on 11 Dec 2026 and is in the password manager; nothing in the apps uses it (the CLI asks for it at `supabase db push`). Backups use their own `backup_reader` login (GitHub secret `BACKUP_DB_PASSWORD`). To replace the key again: `scripts/rotate-supabase-credentials.sh` (hidden prompts, checks real database work after each step, resumable with `--from`). The edge functions prefer a secret key named `default`, otherwise any; with one key, that's it.
- **Backup start token** (`BACKUP_DISPATCH_TOKEN` on `syllabus-sync-production`): a fine-grained GitHub token for the backups repository only, with Actions read and write. When it expires, GitHub emails you; run `scripts/setup-backup-dispatch.sh` with a new one. If it stops working, only GitHub's schedule runs and the 30-hour alert still works.
- **Expiry:**

  | Credential                                                                   | Expires                                                               |
  | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
  | Backup start token                                                           | 1 year from 16 Dec 2026 if created as instructed. GitHub emails first |
  | Supabase, Resend, OpenRouteService, Google, Transport for NSW and VAPID keys | None recorded                                                         |
  | Website certificates                                                         | Feb to Mar 2027; Cloudflare renews them                               |
  | Domains                                                                      | Apr, Jul and Aug 2027 (section 11)                                    |

- **Google keys:** six in the Google Cloud project "Sylla" and two in "Syllabus Sync Review", all created since Nov 2026 and all restricted. Billing showed A$0.00.
- **Google sign-in client** (project number 886749619590): Google names **Raouf's** Google account as its support contact, and the founder's account has no access to the project. So it's almost certainly in Raouf's account; only Raouf can confirm that, or change it. Seven accounts sign in with it: Raouf shouldn't delete that project or client. To move it, create a client in the founder's project, put it in Supabase, test it, and only then retire the old one.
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

**University review environment**: leave it alone while the University is reviewing. Don't reset its data, change passwords, send codes to the University mailbox or redeploy. It uses its own Supabase project (`hellzfoicjzyibugdfzb`) with synthetic data and its own keys, so production changes don't reach it. Reviewer guide and runbook: `docs/review/`.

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
| Every 3 months, 30 minutes | Download the newest backup to the external SSD, check it opens, and delete copies over 90 days old (`operations/backup-and-recovery.md`)                                                                                                                      |
| Every year                 | Renew the domains before they expire (`pouyaalavi.dev` Apr, `syllabus-sync.app` Jul, `leoalavi.dev` Aug 2027): Cloudflare → Domain Registration. Renew the backup start token. Update unit data and academic dates (if permitted). Re-read the privacy policy |

Commit something to this repository at least every 60 days, or GitHub switches off `uptime.yml`'s schedule (Actions → Uptime → Enable). The private backups repository isn't affected.

## 12. Known limits and open exposure

- Free plans: Cloudflare Workers Free (100,000 requests a day; all five cron triggers used), Supabase Free (no support, no automatic backups), GitHub Free (2,000 private Actions minutes a month), Resend Free. Nothing is billed.
- Place search in Campus Navigation returns campus places only: Google's paid search is off (`PLACES_SEARCH_ENABLED`).
- A restore has been rehearsed into throwaway databases, not onto a new hosted project.
- Email reminders aren't built (the Settings page says so). Push reminders are.
- Legal pages are drafts, in English only; the Vercel history note is on branch `legal/vercel-history-note`. On the information site, the website terms and the placeholder `/status` page are `noindex` and out of the sitemap; its own privacy page is indexed but its approval is still unticked in its `docs/launch-checklist.md`.
- Astronomy Open Night serves its app for any address, so invalid addresses there answer 200 with the app (canonical `/`), not 404. That's what keeps app pages refresh-safe; Search Console may list them as duplicates or soft 404s, which is harmless.
- The information site's build tooling has six moderate advisories inside OpenNext's pinned dependencies; clearing them needs Next.js 16.5. Production dependencies have none.
- Dependabot alerts are on for all six of the founder's project repositories (alerts only, no automatic pull requests; the last three were turned on 23 Dec 2026). They're off on Raouf's `syllabus-sync-info-site`: only Raouf can turn them on (Settings → Advanced Security). `portfolio` has one open medium alert, `terser`, a build tool that visitors never receive; it waits for an OpenNext update.
- CI doesn't run the signed-in browser tests. To run them: start Docker and `npx supabase start`, create a local test user, set `E2E_EMAIL` and `E2E_PASSWORD`, point the app at the local database, and add `--workers=1 --timeout=240000`.
- Campus Navigation's iOS build fails on this Mac (Xcode 27.2's `lipo` rejects Flutter 3.44's architecture check); it builds in CI on macOS 15.
- No DMARC record on the three email domains; SPF and DKIM are in place and mail flows. Optional and safe to add in Cloudflare → DNS, on each domain: a TXT record named `_dmarc` with the value `v=DMARC1; p=none;`. It only monitors. Don't use `quarantine` or `reject` without checking every sender first.
- **Public Git history still contains University material**, though none is in the current files or the live sites: in `syllabus-sync`, the review brief and email draft to the University (`docs/review/`), demo email drafts, the University logo and map-scraping scripts; in `campus-navigation`, the University map PDFs, overlays, location guides and exam-site lists (`MAP_Data/`, `MQ_Full.geojson`). Six Google API keys from January to April 2026 are there too (one in `syllabus-sync`, five in `campus-navigation`). Four were first committed by Raouf and two by the founder. None is a current key: all current ones were created since November 2026, and none of the six shows as recently deleted in the founder's project. One was rejected by Google as expired in early December; **whether the other five still work isn't confirmed**. Whoever owns them can check in Google Cloud → Credentials and delete any dated before November 2026 that nothing uses. The old OpenRouteService key there is revoked. No database, email or GitHub credential was found. Removing these needs a history rewrite and force-push, which hasn't been approved; forks, caches and archives may hold copies regardless.

## 13. Founder's remaining steps

Checked on the live site on 28 Dec 2026: password sign-in; a test deadline added, reloaded, edited and deleted, with nothing left behind; sign-out; Sylla's panel in preview mode; the campus map. All reminder types are on in the founder's settings, but push is off in that browser and wasn't tested.

1. **Google sign-in (2 min, only with an account created through Google).** On 28 Dec Google approved `leo.alavi.dev@gmail.com`, then Supabase refused it (`signup_disabled`): no Syllabus Sync account is linked to it and registrations are closed. That refusal is correct, but **a completed Google sign-in hasn't been seen since the 11 Dec key change**. Seven accounts use it.
2. **SSD copy (2 min).** The founder copied the 28 Dec backup to the SSD; that copy wasn't checked. Add the recovery instructions beside it, then run the two checks in their `README.txt`.
3. **Sender address: set, sending not proven.** `VERIFICATION_EMAIL_FROM` was set to `leo@syllabus-sync.app` on 28 Dec; its earlier value couldn't be read. Resend shows the domain verified. Only the overdue-backup alert uses it, and Resend shows no email sent in the 30 days before, so the first real alert will be the first proof. GitHub's own failure emails don't depend on it.
4. **Optional:** a push reminder on a real phone. With notifications on, a deadline due in 1 hour 5 minutes with a 1-hour reminder sends one notification within 10 minutes.

**Approvals, when ready:** privacy policy and terms (`legal/REVIEW_NOTES.md`; merge `legal/vercel-history-note` with them). Live AI, registrations and the store release wait for the University (sections 8 to 10).

## 14. Starting development again

1. `git pull` in `Syllabus-Sync`, `Sylla` and `campus-navigation`. Read sections 1, 6 and 12 here.
2. Syllabus Sync and Sylla: Node 22, `npm ci`, then `npm run dev`. Campus Navigation: Flutter, `flutter pub get`, `flutter test`. Set-up details: `docs/setup/ENVIRONMENT_SETUP.md`.
3. Use a local database (`npx supabase start`, needs Docker and several GB), never production.
4. Merge waiting security updates first, one repository at a time, with CI passing.
5. Before any migration, run the Backup workflow by hand. Deploy as in section 4, then run the smoke test.
