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
- [x] **Retention (90 and 45 days) is live**: both database functions are in production and the daily job calls them.
- [x] **AI provider**: Cloudflare Workers AI with Gemma 4 26B (founder, 8 December 2026). Live AI is off. Cloudflare's statements about training and retention were read on 8 December; `Sylla/docs/ai-compliance.md` has the sources. Change section 11 when it's switched on.
- [x] **Age**: 18+ for live AI is our own rule, confirmed in Sylla before use. It's self-declared, not verified.
- [x] **Backups**: first backup succeeded on 8 December 2026; section 11 says "In place".
- [ ] **Sentry.** Section 6 describes Sentry. Either enable it with the privacy settings in `docs/monitoring.md`, or reword section 6 to say it isn't used.
- [ ] **Cloudflare Web Analytics.** Same: enable it with the documented settings, or remove it from the policy.
- [x] **Supabase project region**: Sydney (`ap-southeast-2`). Other providers process data overseas.
- [x] **Contact address.** `leo@leoalavi.dev` (founder decision, 30 Nov 2026), used by all three products via `APP_CONFIG.contactEmail` and Campus Navigation's `ProductConfig`.
- [ ] **Translations.** The page is English-only, marked authoritative. The old translated policy (35 languages) described outdated hosting (Vercel) and no longer matches. Translate only after final review.

## Statements to check with someone else

The rest is a description of how the products work, checked against the code below.

| Statement                                                                             | Who                   | Why                                                               |
| ------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------- |
| Privacy 5: overseas providers                                                         | Lawyer                | Whether naming them meets APP 8                                   |
| Privacy 7: how long data is kept, including backups for 90 days after deletion        | Lawyer                | Whether that fits APP 11.2 and a student's deletion request       |
| Privacy 10 and Terms 2: ages; live AI 18+ by self-declaration                         | Lawyer                | Some first-years are 17                                           |
| Privacy generally: whether the Privacy Act applies to a small, unincorporated team    | Lawyer                | The drafts act as if it does                                      |
| Terms intro: "developed by Leo Alavi and Mohammad Raouf Abedini (Perky Coders, “we”)" | Lawyer, both founders | Who is legally responsible. Perky Coders' legal form isn't stated |
| Terms 9: liability and consumer guarantees; Terms 10: continued use means acceptance  | Lawyer                | Unfair contract terms and Australian Consumer Law                 |
| Terms 7: "our software" and licences                                                  | Lawyer, University    | Student IP from coursework is unresolved                          |
| Terms 1: independence wording                                                         | University            | Provisional                                                       |
| Terms 6: University information and maps belong to their owners                       | University            | Permission is pending; crediting isn't permission                 |
| Terms 2 and 4: Sylla and academic integrity                                           | University            | Should match current policy                                       |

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

- Hosting: Vercel → Cloudflare. Section 5 keeps a short note that Vercel hosted the websites until 9 December 2026 (historical disclosure; check the wording).
- 8 December 2026: AI provider is Cloudflare, not Google Gemini; added consent, backups and stronger academic-integrity terms.
- Added: Open-Meteo, Google Weather, Transport for NSW, OpenRouteService.
- Added: Sylla and Campus Navigation sections, retention table and overseas processing.
- Terms: the warranty exclusion is now subject to the Australian Consumer Law; added an AI-accuracy clause, a walking-safety clause and the independence clause.
