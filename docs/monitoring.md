# Error monitoring and analytics

**To switch both on, follow section 3 of the [handover guide](HANDOVER.md).** This page is the detail behind it.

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
4. **Rebuild and deploy** (with approval), then trigger a test error on a preview and check the event contains no URL query, body or IP.

**How it loads:**

- **Browser errors:** `instrumentation-client.ts` loads `config/sentry/sentry.client.config.ts`. The SDK (`@sentry/browser`) is downloaded only when a DSN was set at build time.
- **Server errors:** `instrumentation.ts` sends the error type, route and stack location, never the message, to Cloudflare's logs always and to Sentry when a DSN is set (`lib/observability/server-errors.ts`). Sentry's own server SDKs don't run reliably under OpenNext on Workers.

## Cloudflare logs and uptime (on)

- **Worker logs:** enabled for both Workers (Cloudflare dashboard → Workers → the Worker → Observability).
- **Uptime:** `.github/workflows/uptime.yml` and a private copy run `ops/offsite-backup/watch.sh`. A failure emails the repository owner. GitHub skips many scheduled runs, so a free external monitor is recommended: [handover guide](HANDOVER.md), section 3.

## Cloudflare Web Analytics (free)

**What it collects:** cookieless, aggregate page views (path, referrer, country, browser) with no cross-site tracking.

**Where it doesn't load:** pages whose URLs can carry one-time codes: `/auth/*`, `/reset-password`, `/verify`, `/api/*` (`lib/analytics/cloudflare.ts`).

**CSP:** the `static.cloudflareinsights.com` script and the `cloudflareinsights.com` reporting endpoint are added only when the token is set (`lib/security/csp.ts`). Tests: `tests/unit/cloudflare-analytics.test.ts`.

**Founder actions:**

1. **Create the site.** In the Cloudflare dashboard (Leo account), go to Analytics & Logs → Web Analytics → **Add a site** → `www.syllabus-sync.app`.
2. **Use the manual JS snippet.** Choose "manual JS snippet", **not** automatic injection: automatic injection is blocked by the nonce-based CSP. Copy only the **token**.
3. **Set the variable and deploy.** Run `scripts/configure-monitoring.sh` and paste the token at its hidden prompt. It writes `NEXT_PUBLIC_CF_WEB_ANALYTICS_TOKEN` to `.env.production.local`. Then rebuild and deploy with approval.
4. **Sylla:** add a second site for `sylla.syllabus-sync.app`, then run `scripts/configure-monitoring.sh both` to enter all four values in one go. Sylla's code is ready (`Sylla/docs/monitoring.md`).

**Engagement and retention (no extra tracking):** weekly active students, units added and Sylla requests per student can be counted from the existing tables (`user_sessions`, `units`, `sylla_ai_requests`) with aggregate SQL queries. Nothing new is collected.
