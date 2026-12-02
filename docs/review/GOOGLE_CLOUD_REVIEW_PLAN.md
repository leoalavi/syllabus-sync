# Google Cloud for the review environment ("Syllabus Sync Review")

Prepared 2 December 2026. Production's Google project, keys and quotas are **not** touched.

## 1. APIs the review environment calls (checked in code)

| API to enable           | SKU billed                                                                                                     | Called by                                                                                      | Tier: free per month |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------- |
| **Maps JavaScript API** | Dynamic Maps                                                                                                   | Syllabus Sync Campus page (browser); Campus Navigation Google renderer (browser)               | Essentials: 10,000   |
| **Places API (New)**    | Autocomplete Requests                                                                                          | Syllabus Sync `/api/maps/place-search` (server); Campus Navigation `maps-places` Edge Function | Essentials: 10,000   |
| **Places API (New)**    | Place Details (fields: id, displayName, formattedAddress, location, primaryType; displayName makes it **Pro**) | Syllabus Sync `/api/maps/place-details` (server)                                               | Pro: 5,000           |
| **Routes API**          | Compute Routes (DRIVE requests are traffic-aware, so **Pro**; counted conservatively as Pro)                   | Syllabus Sync `/api/maps/routes` (server); Campus Navigation `maps-routes` Edge Function       | Pro: 5,000           |

**Not needed:**

- Places API (Legacy): no longer used; `maps-places` was moved to Places API (New).
- Weather API: Syllabus Sync falls back to Open-Meteo.
- Geocoding.
- Any ORS key: OpenRouteService is used only by the withheld campus map.

Source for the allowances: [Google Maps Platform pricing overview](https://developers.google.com/maps/billing-and-pricing/overview) and [pricing categories](https://developers.google.com/maps/billing-and-pricing/pricing-categories) (Essentials 10,000, Pro 5,000, Enterprise 1,000 free calls per SKU per month).

## 2. Shared billing account

A separate **project** isolates keys and quotas. If it's linked to the **same billing account** as production, though, treat the free allowances as **shared** with production, because Google aggregates usage across a billing account's projects.

**Recommendation:** keep the same billing account (no new card needed), and cap review usage with **per-day quotas**. Unlike budget alerts, quotas actually stop requests once reached.

**Allocation:** review gets at most ~20% of each free allowance, leaving at least 80% for production.

| SKU                                | Free per month | Review allocation per month | **Daily quota to set** | Worst case per month (31 days) |
| ---------------------------------- | -------------- | --------------------------- | ---------------------- | ------------------------------ |
| Dynamic Maps (Maps JavaScript)     | 10,000         | ≤ 2,000                     | **60 map loads/day**   | 1,860 (18.6%)                  |
| Places (New) Autocomplete Requests | 10,000         | ≤ 2,000                     | **60 requests/day**    | 1,860 (18.6%)                  |
| Places (New) Place Details (Pro)   | 5,000          | ≤ 1,000                     | **30 requests/day**    | 930 (18.6%)                    |
| Routes Compute Routes (Pro)        | 5,000          | ≤ 1,000                     | **30 requests/day**    | 930 (18.6%)                    |

**Check before relying on this:** in Billing → Reports (last full month, grouped by SKU), confirm production stays below **80%** of each allowance. If production is higher, halve the review quotas.

**Expected review usage:** a few reviewers over a few weeks, i.e. tens of calls a day. Hitting a quota simply makes that feature return an error until the next day; it never produces a charge.

**Second layer:** both apps also apply their own per-identity rate limits (Syllabus Sync's server limiter; the Edge Functions' 30–60 requests a minute).

## 3. Keys

| Key                    | Application restriction                                                                                           | API restriction              | Goes to                                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Review browser key** | Websites: `https://review.syllabus-sync.app/*`, `https://navigation-review.syllabus-sync.app/*`                   | Maps JavaScript API          | Syllabus Sync and Campus Navigation review builds (via `set-review-secrets.sh`)                                                                        |
| **Review server key**  | None. Workers and Edge Functions have no fixed IP, so it stays server-side only and is never in a browser bundle. | Routes API, Places API (New) | Syllabus Sync review Worker secret `GOOGLE_ROUTES_API_KEY` (via the script), and the Supabase Edge Function secret `GOOGLE_ROUTES_API_KEY` (dashboard) |

## 4. Abuse resistance (not just CORS)

| Path                                        | How it's protected                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Syllabus Sync server routes (`/api/maps/*`) | Only reachable through `review.syllabus-sync.app`, where Cloudflare Access plus the Worker's own Access JWT check runs on every request, including API calls                                                                                                                                                       |
| Campus Navigation Edge Functions            | The review web app calls them **same-origin**; the Access-protected Worker forwards them with `x-review-proxy-secret`. The review copies **refuse any request without the secret**: direct calls to `…supabase.co/functions/v1/…` get **401** (503 until the secret is set). CORS is kept, but it isn't relied on. |
| Browser key                                 | Restricted to the two review hostnames and to Maps JavaScript only. Daily quota capped.                                                                                                                                                                                                                            |
