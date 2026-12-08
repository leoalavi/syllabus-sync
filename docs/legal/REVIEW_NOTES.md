# Privacy policy and terms: review notes

**Status:** DRAFT. Not reviewed by a lawyer.

**Sources:**

- Privacy policy: `lib/legal/privacy-policy.ts`
- Terms of use: `lib/legal/terms.ts`
- Both rendered at `/privacy` and `/terms` by `components/legal/LegalDocument.tsx`.

These two documents cover all three products: Syllabus Sync, Sylla and Campus Navigation. Sylla and Campus Navigation link to them.

## Before publishing (must be done or confirmed)

Change `status: 'draft'` to `'published'` only when every item is ticked.

**Implemented vs pending:** the policy's section 11 lists every practice that's built but not yet live. Update a row to "In place" only after it's deployed **and** verified in production. In particular, don't mark retention as in place until the first `/api/cron/data-retention` production run reports `ok: true`.

- [ ] **Founder review of every statement.**
- [ ] **Legal review**, if you decide to obtain one. Useful focus areas:
  - Australian Privacy Principles (APP 1, 5, 8 cross-border, 11, 12, 13);
  - Australian Consumer Law clause;
  - governing law (NSW).
- [ ] **Audit-log retention (90 days) is live.** The `20261130120000_retention_and_account_deletion.sql` migration must be applied to production, and the Worker deployed with the `30 3 * * *` cron. Until then, production audit logs are kept indefinitely and the 90-day statement is untrue.
- [ ] **Sylla usage retention (45 days) is live.** Same cron. `sylla_cleanup_old_ai_requests()` already exists in production but was never scheduled.
- [ ] **Gemini API tier.** Not confirmed (no access from the codebase). Check it in Google AI Studio → API keys ("Plan" column) or → Projects ("Billing Tier" column) for the project behind Sylla's `GEMINI_API_KEY`. "Paid" requires an active Cloud Billing account on that project.
  - **Terms checked 30 Nov 2026** (Gemini API Additional Terms, effective 23 Mar 2026):
    - **Unpaid:** content may be used to improve Google's products and read by human reviewers; Google advises against sending personal information.
    - **Paid:** not used for product improvement; logged for a limited period for abuse detection; covered by Google's data processing addendum.
  - **Policy:** section 3 states the unpaid terms apply until the tier is confirmed. If you move to paid, change that paragraph and the section 11 row.
- [ ] **Age (decision needed).** Gemini's terms require users to be 18+, and bar use in a service "directed at, or likely to be accessed by" people under 18.
  - **Current drafts:** Sylla is 18+ in both the policy and the terms.
  - **Decide:**
    - ~~whether Sylla needs an age confirmation in its UI~~ (built 8 Dec 2026, required before live AI);
    - whether "likely to be accessed by" under-18s (some first-year students are 17) is acceptable risk. Worth a legal question.
  - The terms also describe use "for professional or business purposes"; ask about this in any legal review.
- [ ] **Sentry.** Section 6 describes Sentry. Either enable it with the privacy settings in `docs/monitoring.md`, or reword section 6 to say it isn't used.
- [ ] **Cloudflare Web Analytics.** Same: enable it with the documented settings, or remove it from the policy.
- [ ] **Supabase project region.** Confirm it and, if helpful, name it in section 5 (cross-border disclosure).
- [x] **Contact address.** `leo@leoalavi.dev` (founder decision, 30 Nov 2026), used by all three products via `APP_CONFIG.contactEmail` and Campus Navigation's `ProductConfig`.
- [ ] **Translations.** The page is English-only, marked authoritative. The old translated policy (35 languages) described outdated hosting (Vercel) and no longer matches. Translate only after final review.

## Evidence for each claim (checked 30 Nov 2026)

| Claim                                                        | Evidence                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile fields: name, email, course, faculty, year, avatar   | `lib/supabase/database.types.ts` (`profiles`). Student ID removed (`tests/i18n/student-id-fully-removed.test.ts`).                                                                                                                                                                                |
| Avatars are public-URL objects in Supabase Storage           | `lib/store/profilesStore.ts` (`getPublicUrl`)                                                                                                                                                                                                                                                     |
| Every user table is per-user with RLS                        | 25/25 isolation checks (local, Nov 2026); FK list below                                                                                                                                                                                                                                           |
| Account deletion removes account data                        | 18 tables `ON DELETE CASCADE` to `auth.users`, verified on a local database built from all migrations. `audit_logs.user_id` is `SET NULL` (kept up to 90 days by design). Avatars removed by `lib/server/avatar-cleanup.ts` (new). `events.last_modified_by` fixed to `SET NULL` (new migration). |
| Data export                                                  | `features/settings/components/privacy/ExportDataDialog.tsx` (Settings)                                                                                                                                                                                                                            |
| Security logs hold IP, browser, email                        | `audit_logs`, `auth_audit_logs` columns. `public.user_sessions` exists but nothing writes to it. Session IP and browser are held by Supabase Auth (`auth.sessions`).                                                                                                                              |
| Rate limits in Supabase Postgres                             | `lib/services/rateLimitService.ts` (no Upstash secrets on the Worker since Dec 2026)                                                                                                                                                                                                              |
| Weather gets approximate location only                       | `components/layout/weather/useWeather.ts` rounds to 2 decimals (new)                                                                                                                                                                                                                              |
| Sylla stores no message text                                 | `sylla_ai_requests` columns (counts, status, model, `ip_hash`); no table holds prompts                                                                                                                                                                                                            |
| Sylla chat history is local per account                      | `Sylla/lib/sylla/store.ts` (`sylla:v1:<name>:u:<userId>`)                                                                                                                                                                                                                                         |
| Sylla context is the student's own data via their session    | `Sylla/lib/sylla/student-context.ts` (anon key and the user's cookie, RLS)                                                                                                                                                                                                                        |
| Uploads not stored                                           | `Sylla/app/api/sylla/chat/route.ts` extracts text in memory; no storage write                                                                                                                                                                                                                     |
| Sylla does no web retrieval                                  | No fetch or tool calls to external sites in Sylla                                                                                                                                                                                                                                                 |
| Campus Navigation: no account, foreground location only      | No auth in the app. Android requests fine and coarse location only (no `ACCESS_BACKGROUND_LOCATION`); iOS `NSLocationWhenInUseUsageDescription` only.                                                                                                                                             |
| Campus Navigation sends coordinates to routing and transport | `supabase/functions/maps-routes`, `tfnsw-proxy` (`lat`, `lng`)                                                                                                                                                                                                                                    |
| Campus Navigation rate-limits by IP                          | `maps-routes/index.ts` (`cf-connecting-ip`)                                                                                                                                                                                                                                                       |
| Campus Navigation local notifications                        | `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` in the Android manifest                                                                                                                                                                                                                            |
| Essential cookies only                                       | Supabase auth cookies (`.syllabus-sync.app`), `__Host-csrf`, migration marker; no analytics or ads SDKs in any `package.json` or `pubspec.yaml`                                                                                                                                                   |

## Changes from the previous policy and terms

- Hosting: Vercel → Cloudflare, with Vercel still serving Sylla.
- Added: Gemini, Upstash, Open-Meteo, Google Weather, Transport for NSW, OpenRouteService.
- Added: Sylla and Campus Navigation sections, retention table and overseas processing.
- Terms: the warranty exclusion is now subject to the Australian Consumer Law; added an AI-accuracy clause, a walking-safety clause and the independence clause.
