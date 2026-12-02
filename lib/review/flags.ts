/**
 * Deployment flags for access restriction and the private University review
 * environment (prepared 1 Dec 2026).
 *
 * Every flag defaults to today's production behaviour when unset, so adding
 * this module changes nothing until a deployment sets a value deliberately.
 *
 * NEXT_PUBLIC_* values are read through a literal `process.env.NEXT_PUBLIC_X`
 * default parameter: Next.js only inlines literal accesses into the browser
 * bundle, so a dynamic lookup would always be undefined on the client.
 */

function isExplicitFalse(value: string | undefined): boolean {
  return ['false', '0', 'no', 'off', 'closed'].includes(value?.trim().toLowerCase() ?? '');
}

function isExplicitTrue(value: string | undefined): boolean {
  return ['true', '1', 'yes', 'on'].includes(value?.trim().toLowerCase() ?? '');
}

/**
 * Whether new accounts may be created.
 *
 * Closed only when NEXT_PUBLIC_REGISTRATION_OPEN is explicitly false. This is
 * the app-level gate (UI and /api/auth/signup); the hard gate for every path,
 * including first-time Google sign-in, is Supabase Auth's "Allow new users to
 * sign up" setting. Use both. See docs/review/ACCESS_RESTRICTION_PLAN.md.
 */
export function isRegistrationOpen(
  value: string | undefined = process.env.NEXT_PUBLIC_REGISTRATION_OPEN,
): boolean {
  return !isExplicitFalse(value);
}

/**
 * True only on the private University review deployment. Controls the review
 * banner and noindex. It does NOT relax any security behaviour: the review
 * Worker keeps DEPLOYMENT_ENV=production.
 */
export function isReviewEnvironment(
  value: string | undefined = process.env.NEXT_PUBLIC_REVIEW_ENVIRONMENT,
): boolean {
  return isExplicitTrue(value);
}

/**
 * Whether the University's campus map raster and overlays may be shown.
 *
 * Unset means enabled (current production behaviour). The review deployment
 * sets it to false until the University confirms the map may be included in
 * the private review; the Campus page then offers the Google map only, and the
 * review build also strips the files from the deployed assets
 * (scripts/review/build-review.sh), so they cannot be fetched directly either.
 */
export function isUniversityMapEnabled(
  value: string | undefined = process.env.NEXT_PUBLIC_UNIVERSITY_MAP_ENABLED,
): boolean {
  return !isExplicitFalse(value);
}
