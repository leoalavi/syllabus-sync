# Error monitoring and analytics

Both are **prepared but off**. They switch on only when a founder creates the
service and supplies the setting below. Neither requires a paid plan.

## Sentry: error monitoring (free Developer plan)

**What is sent:** JavaScript errors and stack traces only.

| Privacy setting                                                                                                                         | Where it's enforced                            |
| --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| No performance traces or profiling                                                                                                      | `tracesSampleRate: 0`, `profilesSampleRate: 0` |
| No Session Replay                                                                                                                       | Replay integration removed; sample rates 0     |
| No default PII (IP address, cookies, request bodies)                                                                                    | `sendDefaultPii: false`                        |
| Request bodies, cookies, auth/CSRF headers removed                                                                                      | `lib/observability/sentry-scrub.ts`            |
| The whole request dropped for sign-in, sign-up, password, MFA and passkey routes                                                        | same file                                      |
| Query strings and fragments stripped from every URL, including breadcrumbs (no sign-in codes, tokens, redirect targets or search terms) | same file                                      |
| Console breadcrumbs dropped (log arguments can hold student data)                                                                       | same file                                      |
| User identity reduced to an opaque id (no email, name, username or IP)                                                                  | same file                                      |

Tests: `tests/security/sentry-privacy-config.test.ts` and `tests/security/sentry-request-body-scrub.test.ts`.

**Plan limits (free, no card):** Sentry's free Developer plan has a monthly error quota. When it's used up, events are dropped, not billed, as long as no pay-as-you-go budget is added. Cloudflare Web Analytics is free with no paid tier involved.

**Founder actions:**

1. **Create the project.** Create a free Sentry account and a "Next.js" project named `syllabus-sync`.
2. **Project settings:**
   - Security & Privacy → turn on **"Prevent Storing of IP Addresses"**.
   - Keep **Data Scrubber** and **Use Default Scrubbers** on.
   - Subscription → leave on the free plan. Don't add pay-as-you-go budget, so the quota is a hard cap.
3. **Set the build-time variable securely.** Run `scripts/configure-monitoring.sh` and paste the DSN at its hidden prompt. It validates the value, writes `NEXT_PUBLIC_SENTRY_DSN` to the gitignored `.env.production.local` (mode 600) and prints nothing back. Never paste the DSN into chat, an issue or a commit.
4. **Upload source maps (optional).** This needs `SENTRY_AUTH_TOKEN`, a secret, as a build environment variable. It isn't required for error capture.
5. **Rebuild and deploy** (with approval), then trigger a test error on a preview and check the event contains no URL query, body or IP.

**Known limitations:**

- **Server errors:** `config/sentry/sentry.server.config.ts` and `sentry.edge.config.ts` are loaded only by a Next.js `instrumentation.ts`, which this project doesn't have. With OpenNext on Cloudflare Workers, the Node Sentry SDK isn't guaranteed to run. Browser errors are covered. For server errors on Workers, evaluate `@sentry/cloudflare` separately; it's not added yet.
- **Dependency warnings:** `@sentry/nextjs` 10.x pulls in `glob` and `minimatch` versions flagged by `npm audit` (5 moderate). They're used only by Sentry's build-time plugin, not at runtime. Fixing them needs `@sentry/nextjs` 11 (a major upgrade). Do that upgrade when switching Sentry on.

## Cloudflare Web Analytics (free)

**What it collects:** cookieless, aggregate page views (path, referrer, country, browser) with no cross-site tracking.

**Where it doesn't load:** pages whose URLs can carry one-time codes: `/auth/*`, `/reset-password`, `/verify`, `/api/*` (`lib/analytics/cloudflare.ts`).

**CSP:** the `static.cloudflareinsights.com` script and the `cloudflareinsights.com` reporting endpoint are added only when the token is set (`lib/security/csp.ts`). Tests: `tests/unit/cloudflare-analytics.test.ts`.

**Founder actions:**

1. **Create the site.** In the Cloudflare dashboard (Leo account), go to Analytics & Logs → Web Analytics → **Add a site** → `www.syllabus-sync.app`.
2. **Use the manual JS snippet.** Choose "manual JS snippet", **not** automatic injection: automatic injection is blocked by the nonce-based CSP. Copy only the **token**.
3. **Set the variable and deploy.** Run `scripts/configure-monitoring.sh` and paste the token at its hidden prompt. It writes `NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN` to `.env.production.local`. Then rebuild and deploy with approval.
4. **Sylla:** add a second site for `sylla.syllabus-sync.app`, then run `scripts/configure-monitoring.sh ../Sylla/.env.production.local`. Sylla's code is ready (`Sylla/docs/monitoring.md`).

**Engagement and retention (no extra tracking):** weekly active students, units added and Sylla requests per student can be counted from the existing tables (`user_sessions`, `units`, `sylla_ai_requests`) with aggregate SQL queries. Nothing new is collected.
