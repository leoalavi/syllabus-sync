# Release checklist: Syllabus Sync ecosystem (Session 1, 2027 pilot)

Nothing here authorises a release. Each gate names who clears it:

|     | Who clears it                   |
| --- | ------------------------------- |
| 🔧  | Technical work                  |
| 👤  | Founder approval                |
| 🏛  | Written University confirmation |

Detailed status: `.audit-2026-11/LAUNCH_READINESS_AUDIT.md` (local, not in Git).

## A. University permissions 🏛 (blocking for public launch and promotion)

- [ ] Campus map and four overlays: may they be used? Keep or mask the crest? Exact credit wording? Then set `NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION` (Syllabus Sync) and `--dart-define=CAMPUS_MAP_ATTRIBUTION` (Campus Navigation).
- [ ] Unit facts from the Course Handbook (code, title, credit points, level, school, unit type, link) and the key academic dates.
- [ ] Sylla referencing Unit Guides. Any retrieval over University content (see `Sylla/docs/rag-roadmap.md`).
- [ ] Independence disclaimer wording (provisional text in use).
- [ ] App Store / Google Play distribution, and any commercial or non-commercial condition.
- [ ] "MQ" in identifiers (Android application ID `io.mqnavigation.mq_navigation`) and University colours.
- [ ] Student IP in code begun as COMP3130 coursework.
- [ ] On-campus promotion through Marketing and the Incubator.

## B. Founder decisions 👤

- [ ] Raouf: confirm how `data/mqUnits2026.csv` was produced, and when (`docs/data-sources.md` §1).
- [ ] Confirm photographers:
  - Syllabus Sync `public/images/login-bg.png` (no longer used; only needed to bring it back);
  - Campus Navigation's 9 building photos, home hero and stamps (`campus-navigation/docs/ASSET_INVENTORY.md`).
- [ ] Review and publish the ecosystem privacy policy and terms (`docs/legal/REVIEW_NOTES.md`). Optional legal review.
- [ ] Confirm the Gemini API project is on a paid tier (affects the privacy statement on Google's use of prompts).
- [ ] Choose the contact address for privacy requests.
- [ ] Choose one copyright line for Campus Navigation (`© 2026 Syllabus Sync` vs founder names).
- [ ] Decide the Android and iOS app IDs **before** the first store upload; they're permanent.
- [x] Apply migration `20261130120000_retention_and_account_deletion.sql` to production (done 7 Dec 2026). It enables the 90-day audit-log and 45-day Sylla usage deletion.
- [ ] Approve deploying the changes in this release (Syllabus Sync Worker, Sylla), and the Sylla DNS cutover (`Sylla/docs/cloudflare-cutover.md`).

## C. Credentials and dashboard actions 👤🔧

- [x] **VAPID key.** The original private key was lost, so the pair was replaced with approval (7 Dec 2026; see `docs/push-notifications.md`). The public key is in `wrangler.jsonc`. The push cron (`*/10`) is already wired.
- [ ] Sentry free projects (`syllabus-sync`, `sylla`): turn on "Prevent Storing of IP Addresses". Store each DSN with `scripts/configure-monitoring.sh` (hidden prompt; `docs/monitoring.md`).
- [ ] Cloudflare Web Analytics site tokens (www and sylla). Store them with the same script.
- [ ] Android upload keystore (`campus-navigation/docs/store/ANDROID_RELEASE_SIGNING.md`) and Apple signing.
- [ ] Development Google Maps key for `localhost` (optional).

## D. Before each production deploy 🔧

**Production deploys are manual only.** Pushing to `main` runs CI and must not deploy. Cloudflare Workers Builds for `syllabus-sync-production` was switched off on 7 Dec 2026 because it rebuilt with outdated dashboard variables and broke the campus map. Keep it off. If a "Workers Builds" check appears on a commit, it has been switched back on.

1. All repos pass CI on `main` (format, lint, types, tests, builds, E2E).
2. `scripts/deploy-production.sh` (build plus bundle checks), then `--deploy` with approval. The previous version is recorded for rollback.
3. Smoke test:
   - `/api/health`;
   - sign in and the wrong-password message;
   - Campus map (Google map, place search, place details, directions);
   - Sylla panel;
   - `/privacy` and `/terms`.
4. Rollback: `npx wrangler versions deploy <previous version>@100% --name syllabus-sync-production -y` (recorded in `.audit-2026-11/rollback-before-deploy.txt`). Don't go back past 7 Dec 2026, 11:44 UTC: older versions carry the replaced Web Push key.

## E. Store submission (Campus Navigation), only after A and B

The full step-by-step list is in `campus-navigation/docs/store/STORE_SUBMISSION_CHECKLIST.md`.

- [ ] Signed release builds: Android App Bundle (198 MB bundle, an estimated 133 MB download per phone; Play's limit is 200 MB) and an iOS archive.
- [ ] Store listing, App Privacy and Data Safety answers (`campus-navigation/docs/store/STORE_LISTING.md`).
- [ ] Screenshots without the University crest or signage implying affiliation.
- [ ] Privacy policy URL is live and published (not draft).

## F. Manual testing that needs real devices or production credentials 👤

Run after an approved deploy. Each item names what it proves.

**Syllabus Sync (production, HTTPS)**

- [ ] **Sign-in errors:** sign in with a wrong password. Expect the clear error, not a generic failure. This needs HTTPS for the `__Host-` cookie, so it can't run locally.
- [ ] **Push notifications** (after the VAPID public key is set), on Chrome desktop, Android Chrome and iOS Safari (installed to the Home Screen; iOS only allows web push for installed apps):
  - Allow notifications.
  - Create a deadline due in 1 hour 5 minutes, with a 1-hour reminder.
  - Within 10 minutes, one notification arrives. Tapping it opens the calendar.
  - No second notification arrives on the next run.
- [ ] **Account deletion:** with a throwaway account that has a profile photo, delete the account. The photo URL then returns 404, and `/api/health` stays healthy.
- [ ] **Retention** (after the migration and deploy): trigger `/api/cron/data-retention` once with the cron secret. Every job shows `ok: true` and the counts match `precheck.sql`. Only then mark retention "In place" in privacy policy section 11.
- [ ] **Screen readers:**
  - VoiceOver (macOS Safari and iOS) on Home, Calendar and Feed: each card reads as "View …, button", and its inner buttons are reachable separately.
  - The error banner is announced.
- [ ] **Keyboard only** (Tab, Enter, Space) on Calendar widgets and Settings → Security: a visible focus ring, and no duplicate tab stops on the switch rows.

**Sylla**

- [ ] **Chat and uploads:** signed in, ask about a unit (the answer uses your units), upload a small PDF, and check the AI notice is visible.
- [ ] **Usage limits:** signed out, the 4th request in a day shows the limit message. Confirm `SYLLA_IP_HASH_SALT` is set on **Vercel** too (it's set on Cloudflare). Without it, clearing cookies resets the limit.
- [ ] **Monitoring** (once a DSN is set): trigger a test error. The Sentry event has no message text, request body, query string or IP.

**Campus Navigation (real phones)**

- [ ] **Install over old builds:** install the new build (`dev.leoalavi.campusnavigation`) on a phone that has an old APK. Both appear; uninstall the old one.
- [ ] **Location:** grant it while the app is in use. Directions work, arrival is detected, and nothing runs in the background.
- [ ] **QR and maps:**
  - The QR scanner works with the camera.
  - The map falls back to OpenStreetMap, with credit shown, when the Maps key isn't restricted to the new package yet.
- [ ] **Settings → About:** privacy policy, terms of use and open-source licences open correctly, in English and one other language.
- [ ] **Accessibility:** TalkBack (Android) and VoiceOver (iOS) on onboarding, map search and settings.
- [ ] **App size:** check the Play download size of the signed App Bundle (198 MB, close to the 200 MB limit).
