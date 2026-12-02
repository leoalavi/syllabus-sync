# University review environment: setup runbook

Prepared 1 December 2026. This is the exact external configuration, in order. Each step is **one founder action**, followed by a check. Nothing here touches production, except the separately approved restrictions in `ACCESS_RESTRICTION_PLAN.md`.

| Product                 | Worker                     | Hostname                              | Repository                                            |
| ----------------------- | -------------------------- | ------------------------------------- | ----------------------------------------------------- |
| Syllabus Sync           | `syllabus-sync-review`     | `review.syllabus-sync.app`            | `Syllabus-Sync` (`wrangler.jsonc` → `env.review`)     |
| Sylla                   | `sylla-review`             | `sylla-review.syllabus-sync.app`      | `Sylla` (`wrangler.jsonc` → `env.review`)             |
| Campus Navigation (web) | `campus-navigation-review` | `navigation-review.syllabus-sync.app` | `campus-navigation` (`wrangler.jsonc` → `env.review`) |

**Shared by all three:** one new Supabase project (`syllabus-sync-review`) and one Cloudflare Access application.

**Approval gates are marked 🔒.** Nothing behind a gate happens until you say so.

---

## Step 1: Create the review Supabase project 🔒 (possible cost)

1. **Decide where the project goes.** The Supabase account connected here already has **two active free projects** (`holmes-and-jay-portfolio`, `candidate-tracker`). Free plans usually allow two active free projects. Choose one:
   - **(a)** Create it in the organisation that holds production (`cxsq…`), if that account has a free slot. **Recommended:** keeps the products together, no cost.
   - **(b)** Pause an unused free project, then create.
   - **(c)** Use a paid organisation. This has a monthly cost, so approve it explicitly.
2. **Create the project** in the Supabase dashboard:
   - Name: `syllabus-sync-review`
   - Region: **Sydney (ap-southeast-2)**
   - Database password: generated. Save it in your password manager.
3. **Note the project ref** (20 characters).
4. **Authentication → Sign In / Providers:**
   - **Allow new users to sign up: OFF.**
   - Email provider: on (sign-in only).
   - Google: **off** (reviewers use the review accounts).
   - Anonymous sign-ins: off.
5. **Authentication → URL Configuration:**
   - Site URL: `https://review.syllabus-sync.app`
   - Redirect URLs: `https://review.syllabus-sync.app/**` and `https://sylla-review.syllabus-sync.app/**`
6. **Apply the schema.** 🔒
   - The review project ref is **`hellzfoicjzyibugdfzb`**; the script refuses any other.
   - It prompts for the Session pooler host (dashboard → Connect → Session pooler) and the DB password (hidden), shows a dry run, then asks you to type `apply`.
   - "Automatic API grants" is **off** in this project, so the script wraps the 83 production migrations with two review-only files from `supabase/review-migrations/`:
     - a bootstrap that lets the chain run exactly as in production;
     - a final least-privilege step. It grants `anon` and `authenticated` only what their RLS policies allow (signed-out visitors: public event rows only), gives `service_role` plain DML, revokes TRUNCATE/TRIGGER/REFERENCES, and resets default privileges to none.
   - Verified on an exact local replica on 2 Dec 2026.
   ```bash
   scripts/review/apply-review-migrations.sh hellzfoicjzyibugdfzb
   ```
7. **Seed the synthetic data and reviewer accounts.** 🔒
   - At the hidden prompt, paste the project's **secret** key (Project Settings → API Keys → `sb_secret_…`). It can be revoked on its own later.
   - New passwords go only to `~/.syllabus-sync-review/credentials.txt` (mode 600).
   ```bash
   node scripts/review/seed-review.mjs --url https://hellzfoicjzyibugdfzb.supabase.co --confirm hellzfoicjzyibugdfzb
   ```
8. **Edge Functions for Campus Navigation** 🔒 (walking routes, place search, live departures).
   - Deploy `maps-routes`, `maps-places` and `tfnsw-proxy` from `campus-navigation/supabase/functions` to the review project.
   - Review-only secrets:
     - `ORS_API_KEY`: a **new** ORS key;
     - `GOOGLE_ROUTES_API_KEY`: the review server key;
     - `TFNSW_API_KEY`: a **new** free TfNSW Open Data key; optional, and without it live departures stay off;
     - `ALLOWED_WEB_ORIGINS=https://navigation-review.syllabus-sync.app`.

**Check (done by Claude, read-only, after 6–7):**

- 85 migrations recorded.
- 3 users, each with 4 units and 8–12 assessments.
- `app_config.signup_enabled = false`.
- The isolation suite passes against the review project: own data only, cross-user reads and writes refused, signed-out visitors see nothing, internal tables blocked.

## Step 2: Cloudflare Access (Zero Trust, free up to 50 users) 🔒

1. **Set up Zero Trust.** Cloudflare dashboard (Leo account) → Zero Trust. Choose a team name, e.g. `syllabus-sync`, which gives the team domain `syllabus-sync.cloudflareaccess.com`. Pick the **Free** plan.
2. **Login method:** Settings → Authentication → add **One-time PIN**.
3. **Create the application:** Access → Applications → Add → **Self-hosted**.
   - Name: `University review`
   - Hostnames: `review.syllabus-sync.app`, `sylla-review.syllabus-sync.app`, `navigation-review.syllabus-sync.app`
   - Session duration: 24 hours
   - Policy: **Allow**, Include → Emails → your address plus the reviewer addresses Damian nominates. No "Everyone" rule.
4. **Copy the Application Audience (AUD) tag.**
5. **Put the team domain and AUD into the code.** In **all three** `wrangler.jsonc` `env.review` blocks, replace:
   - `ACCESS_TEAM_DOMAIN`: `REPLACE_ME.cloudflareaccess.com` → your team domain
   - `ACCESS_AUD`: `REPLACE_ME` → the AUD tag

   Neither value is a secret. 🔒 This is a commit.

**Why Access goes first:** the hostnames are covered before any Worker exists. Each Worker also refuses every request without a valid Access token, and fails closed (503) while the values are still placeholders.

## Step 3: Review API keys 🔒

All keys are new. **Never reuse a production key.** Use a separate Google Cloud project (`syllabus-sync-review`) so quotas and billing are isolated.

| Key                   | Restriction                                                                                                                                                                                                                            | Where it goes                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser Maps key**  | HTTP referrers `https://review.syllabus-sync.app/*` and `https://navigation-review.syllabus-sync.app/*`. APIs: Maps JavaScript, Places (New). Daily quota caps set.                                                                    | `Syllabus-Sync/.env.review.local` → `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`; `campus-navigation/.env.review.local` → `GOOGLE_MAPS_WEB_API_KEY` |
| **Server Routes key** | API: Routes only. Daily quota cap.                                                                                                                                                                                                     | `wrangler secret put GOOGLE_ROUTES_API_KEY --env review` (Syllabus Sync)                                                                 |
| **Gemini key**        | **First confirm the billing tier and data-processing terms** (unpaid-tier terms allow Google to use prompts to improve its products; data here is synthetic, but confirm before enabling). Restrict it to the Generative Language API. | `wrangler secret put GOOGLE_GENERATIVE_AI_API_KEY --env review` (Sylla)                                                                  |

**Sylla's spending is capped in our own server code,** not by Google budget alerts, which only notify:

| Control             | Value                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Starting mode       | `SYLLA_AI_PROVIDER=mock`: no Gemini call is possible                                                                                             |
| Per account         | 5 messages a minute, 20 a day, 200 a month (enforced in Postgres)                                                                                |
| Environment ceiling | `SYLLA_GLOBAL_DAILY_REQUEST_CAP=100` chat requests per rolling 24 hours. Fails closed if usage can't be counted.                                 |
| Per-request ceiling | ≤ 700 output tokens; input bounded by 8 context messages × 4,000 characters plus one ≤ 20,000-character file                                     |
| Worst case per day  | about 100 × (~15k input + 0.7k output) tokens ≈ 1.5 M input + 70k output tokens. Multiply by the model's current price to get the daily maximum. |

**To switch Gemini on after confirming its terms:** 🔒

- `Sylla/wrangler.jsonc` `env.review`: set `SYLLA_AI_PROVIDER` to `gemini`, then redeploy Sylla.
- `Syllabus-Sync/wrangler.jsonc` `env.review`: set `NEXT_PUBLIC_REVIEW_SYLLA_AI_MODE` to `live`, then redeploy Syllabus Sync, so the `/review` page stops announcing preview mode.

Sylla's own screens switch automatically.

**To stop spending instantly:** set it back to `mock` (or `wrangler secret delete GOOGLE_GENERATIVE_AI_API_KEY --env review`).

## Step 4: Local review inputs (gitignored, never committed)

**`Syllabus-Sync/.env.review.local`:**

```
NEXT_PUBLIC_SUPABASE_URL=https://<review-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<review anon/publishable key>
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=<review browser key>
```

**`Sylla/.env.review.local`:**

```
NEXT_PUBLIC_SUPABASE_URL=https://<review-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<review anon/publishable key>
```

**`campus-navigation/.env.review.local`:**

```
SUPABASE_URL=https://<review-ref>.supabase.co
SUPABASE_ANON_KEY=<review anon/publishable key>
GOOGLE_MAPS_WEB_API_KEY=<review browser key>
```

The build scripts refuse the production project and any value that also appears in a production `.env` file.

## Step 5: Worker secrets 🔒

Each command prompts for the value; nothing is echoed.

**Syllabus-Sync:**

```bash
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env review
```

```bash
npx wrangler secret put GOOGLE_ROUTES_API_KEY --env review
```

**Sylla:**

```bash
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env review
```

```bash
npx wrangler secret put GOOGLE_GENERATIVE_AI_API_KEY --env review
```

```bash
npx wrangler secret put SYLLA_IP_HASH_SALT --env review
```

For `SYLLA_IP_HASH_SALT`, paste a new random value, e.g. from `openssl rand -base64 32`. `wrangler secret put` creates the Worker if it doesn't exist yet. It does not attach the hostname.

## Step 6: Build, then deploy 🔒 (deploying creates the three DNS records)

Each script builds in isolation and runs its safety checks: no production values, no University map files, and (for Syllabus Sync) no Course Handbook data or key dates. It **deploys only with `--deploy` and `REVIEW_DEPLOY_APPROVED=yes`**. Order:

1. **Syllabus Sync:**
   ```bash
   REVIEW_DEPLOY_APPROVED=yes scripts/review/build-review.sh --deploy
   ```
2. **Sylla:**
   ```bash
   REVIEW_DEPLOY_APPROVED=yes scripts/review/build-review.sh --deploy
   ```
3. **Campus Navigation:**
   ```bash
   REVIEW_DEPLOY_APPROVED=yes scripts/build_review_web.sh --deploy
   ```

## Step 7: Smoke test (I can run this with you)

**Access:**

- [ ] A private window shows the Access login on each of the three hosts.
- [ ] An address that isn't on the list is refused.
- [ ] Requests without an Access token return 403 for `/`, `/api/health`, `/_next/static/...` and `/robots.txt`.

**Syllabus Sync:**

- [ ] `reviewer1` signs in and lands on a populated Home.
- [ ] Calendar shows classes and assessments.
- [ ] Feed shows 12 fictional events.
- [ ] Campus shows the Google map only, with no campus-map toggle.
- [ ] `/signup` shows "Registrations are closed", and `POST /api/auth/signup` returns 403.
- [ ] Unit search offers only the 12 fictional units; the calendar shows fictional key dates.

**Sylla:**

- [ ] The Sylla panel inside Syllabus Sync loads.
- [ ] `sylla-review` shows "Connected to Syllabus Sync" with the same account.
- [ ] While in mock mode, replies are the preview reply; after Gemini is switched on, replies mention the account's fictional units.

**Campus Navigation:**

- [ ] The banner shows; the map is OpenStreetMap or Google with the credit visible; there's no campus-map toggle; no sign-in is required.

**Every product:**

- [ ] The banner and independence statement appear.
- [ ] Responses carry `X-Robots-Tag: noindex`.

**Known item:** if the Sylla panel can't load inside Syllabus Sync on first visit, open the Sylla host once directly (Access then issues its cookie for that host).

## Step 8: Hand over

1. **Send `REVIEW_BRIEF_FOR_MACQUARIE.md`** to Damian. Ask for the reviewer email addresses (then add them to the Access policy), and ask whether the University wants the campus map included.
2. **Send the reviewer passwords out-of-band,** e.g. a password-manager share or a separate message. Never in the same email as the links.

## Resetting the data and rotating reviewer passwords 🔒

Do this before every hand-over, and whenever a password may have been seen.

1. Run `scripts/review/rotate-reviewer-credentials.sh` in a terminal. It asks for the **review** project's secret key at a hidden prompt, restores the three accounts to their clean synthetic state (units, timetable, deadlines, to-dos, events, notifications, XP, Sylla usage counters, audit logs) and writes **new** random passwords only to `~/.syllabus-sync-review/credentials.txt` (mode 600). Nothing secret is printed.
2. Revoke existing sessions (Supabase SQL editor, review project only):
   ```sql
   delete from auth.refresh_tokens where user_id in (select id from auth.users where email like 'reviewer_@review.syllabus-sync.app');
   delete from auth.sessions       where user_id in (select id from auth.users where email like 'reviewer_@review.syllabus-sync.app');
   ```
   An access token that was already issued stays valid until it expires (at most one hour); it can't be refreshed.
3. Move the passwords to your password manager, delete the file, and send each reviewer their password through a different channel from the address.

Sylla chat history is kept only in each reviewer's browser, so a reset doesn't remove it from a browser that has already been used.

## Review-only build behaviour (for reference)

| What                                                      | How                                                                                                                                                                                | Where                                                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| University map and overlays                               | Removed from the build output                                                                                                                                                      | both build scripts (`UNIVERSITY_MAP_ENABLED=false`)                                                                     |
| Photos with unconfirmed photographer / University signage | Replaced with a neutral generated image in the build copy; sources untouched                                                                                                       | SS `scripts/review/build-review.sh`; CN `scripts/build_review_web.sh` (fails if the hero photo's hash is still present) |
| Handbook units, key dates                                 | Replaced with fictional data                                                                                                                                                       | `scripts/review/synthetic-university-data.mjs`                                                                          |
| Live departures                                           | Off unless `REVIEW_TFNSW_ENABLED=true`; the card says so                                                                                                                           | CN build (`--dart-define`), SS `/review` (`NEXT_PUBLIC_REVIEW_TFNSW_ENABLED`)                                           |
| Campus Navigation backend                                 | Same-origin `/functions/v1`, `/rest/v1`, `/auth/v1`, proxied by the Access-protected Worker; function calls carry `x-review-proxy-secret`, which the review Edge Functions require | `cloudflare/review-worker-handler.js` (identical in all three repos)                                                    |

Edge Function secrets on the review project: `REVIEW_PROXY_SECRET` (must equal the Worker secret on `campus-navigation-review`) and `GOOGLE_ROUTES_API_KEY` (review server key; Routes API and Places API (New)). Optional: `TFNSW_API_KEY`, then rebuild Campus Navigation with `REVIEW_TFNSW_ENABLED=true` and set `NEXT_PUBLIC_REVIEW_TFNSW_ENABLED` to `"true"` in Syllabus Sync's `wrangler.jsonc`.

## Including the University campus map later (only on written confirmation) 🔒

1. Record the University's confirmation and the exact credit/disclaimer wording in `ATTRIBUTIONS.md`.
2. **Syllabus Sync `env.review`:**
   - `NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED`: `true`
   - add `NEXT_PUBLIC_CAMPUS_MAP_ATTRIBUTION` with the confirmed wording

   Rebuild and deploy. (The build script then keeps `public/maps`.)

3. **Campus Navigation:**
   ```bash
   UNIVERSITY_MAP_ENABLED=true CAMPUS_MAP_ATTRIBUTION='<wording>' REVIEW_DEPLOY_APPROVED=yes scripts/build_review_web.sh --deploy
   ```

## Pausing or tearing down

- **Lock it immediately:** remove the emails from the Access policy, or delete the policy.
- **Stop AI spend:** set `SYLLA_AI_PROVIDER=mock` and redeploy, or delete the Gemini secret.
- **Remove it entirely:**
  1. Delete the three Workers: `npx wrangler delete --env review` in each repo. This also removes their custom domains and DNS records.
  2. Delete the Access application.
  3. Pause or delete the review Supabase project.
  4. Delete the review API keys.

  Production is unaffected.
