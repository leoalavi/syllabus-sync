# Restricting new registrations and University-owned assets (production)

Prepared 1 December 2026, after Macquarie Commercialisation advised us **not to expand access to additional users** until the University confirms its position.

**Status:** plan only. Nothing here has been applied to production. Each step needs the founder's approval and is fully reversible. **No user, account or record is deleted at any step.**

This plan is separate from the review environment (`SETUP_RUNBOOK.md`), which already has registration closed.

## How accounts can be created today

The code was checked on 1 Dec 2026. Only two paths create accounts, and both run through the one shared production Supabase project:

1. **Email signup**, at `/api/auth/signup` in Syllabus Sync (`supabase.auth.signUp`).
2. **First-time Google sign-in**, through Syllabus Sync's `/auth/callback`. Supabase creates the account on first use.

**No other paths exist:**

- Sylla has no signup of its own; it reuses the Syllabus Sync session.
- Campus Navigation has no accounts.
- Anonymous sign-ins are off (`enable_anonymous_sign_ins = false`).
- The admin `createUser` path is development-only.

## Phase A: close registrations now, with no deploy (priority)

| Step   | Who                  | Action                                                                                                                                                                                                                     | Effect                                                                                                                                                       | Undo                            |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| A0     | Founder              | Run the read-only `.audit-2026-11/migration/precheck.sql`; note the user count. Confirm the daily backup exists (Database → Backups).                                                                                      | Baseline                                                                                                                                                     | n/a                             |
| **A1** | Founder (dashboard)  | Supabase, **production project** → Authentication → Sign In / Providers → **"Allow new users to sign up" → off** → Save.                                                                                                   | Supabase refuses to create **any** new user, including first-time Google sign-in. Existing users can still sign in, keep their sessions and reset passwords. | Switch it back on               |
| **A2** | Founder (SQL editor) | `update public.app_config set value = 'false'::jsonb where key = 'signup_enabled';`                                                                                                                                        | Syllabus Sync's signup API answers "New registrations are currently closed…" instead of passing a raw Supabase error to the form                             | `… set value = 'true'::jsonb …` |
| A3     | Founder              | **Verify:** sign up on the live site with an address that has never been used → refused. Sign in with your own account → works. Try Google with a never-used Google account → refused. Open Sylla while signed in → works. | Confirms both gates, and that existing access is intact                                                                                                      | n/a                             |

**With A1 alone,** a refused Google sign-up shows the generic "Google sign-in failed" message until Phase B is deployed. A2 only affects email signup.

## Phase B: make it clear in the app (next approved Syllabus Sync deploy)

Prepared locally (1 Dec 2026), with tests:

| Step | Change                                                                                                   | Effect                                                                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1   | Add `"NEXT_PUBLIC_REGISTRATION_OPEN": "false"` to the production `vars` in `wrangler.jsonc`, then deploy | `/signup` shows a "Registrations are closed" notice; "Sign up" links disappear from `/login`; `/api/auth/signup` returns 403. A refused Google sign-up shows "New registrations are currently closed…", in 35 languages. |
| B2   | Same deploy, no extra setting                                                                            | Second line of defence: if A1 were ever switched back on by mistake, a Google account created at sign-in is signed out immediately and the user sees the closed message. Existing Google users are unaffected.           |

**To reopen registrations,** do all three: remove the var or set it to `true` and deploy; turn A1 back on; set A2 back to `true`.

## Phase C: University-owned assets in production

| #   | Exposure (see `.audit-2026-11/UNIVERSITY_CONTENT_SAFEGUARDS.md`)                   | Option                                                                                                                                                                                                                                    | Effect on existing users                                                                                                                | Effort / undo                                                                                           |
| --- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| C1  | Campus map raster and overlays are publicly fetchable at `/maps/…` without sign-in | **(a)** Set `NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED=false` and leave `public/maps` out of the deployed assets (same approach as the review build). **(b)** Keep the map, but serve it only to signed-in users through an authenticated route. | **(a)** The Campus page shows Google only; no data lost. **(b)** No visible change.                                                     | **(a)** Ready now; one deploy; undo by redeploying. **(b)** Small code change, not yet written.         |
| C2  | Six unused University images publicly served                                       | Already removed in `34a5e56a`; needs the next deploy                                                                                                                                                                                      | None                                                                                                                                    | Deploy                                                                                                  |
| C3  | Course Handbook unit facts in the public JavaScript bundle (2,306 units)           | **(a)** Keep: minimal facts with links, pending the University's answer. **(b)** Serve the list only to signed-in users through an API instead of the bundle. **(c)** Withdraw it: students type unit codes by hand.                      | **(a)** None. **(b)** None visible. **(c)** Autocomplete is lost. Students' saved units (code and title only) are kept in every option. | **(b)** is a moderate code change; **(c)** is a build-time swap like the review build. Decision needed. |
| C4  | Key academic dates in the public bundle                                            | Same choices as C3                                                                                                                                                                                                                        | Calendar loses official dates under (c)                                                                                                 | Decision needed                                                                                         |
| C5  | Campus Navigation CI uploads release builds (with all assets) as GitHub artifacts  | Remove the `upload-artifact` steps or set `retention-days: 1`; making the repository private (`REPO_VISIBILITY_PLAN.md`) also covers this                                                                                                 | None                                                                                                                                    | One workflow edit; commit approval                                                                      |
| C6  | Campus Navigation store builds                                                     | No store submission, internal track or TestFlight until confirmation                                                                                                                                                                      | None                                                                                                                                    | No action needed                                                                                        |

**Recommendation:**

1. A1–A3 today.
2. B1 together with C1(a) and C2 in the next approved deploy.
3. C5 with the next Campus Navigation commit.
4. C3 and C4: keep (a) until the University answers. Damian's request covers new users, not existing functionality.

## What "preserving existing data" means here

- No account, profile, unit, deadline, to-do, event, preference or Sylla usage row is deleted or changed. The only database write is the single `app_config` row in A2.
- Existing users keep signing in exactly as before, with password, Google, passkeys or MFA.
- University asset files are kept in the repository and backups; they are only left out of what's deployed.
