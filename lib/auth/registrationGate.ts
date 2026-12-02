/**
 * Helpers for refusing new accounts while registration is closed.
 *
 * The authoritative block is Supabase Auth's "Allow new users to sign up"
 * setting: with it off, Supabase refuses to create the user and the OAuth
 * callback receives an error. These helpers only make that outcome readable,
 * and add a second line of defence if the setting was missed: a Google
 * account created moments ago is signed out instead of being let in.
 */

/** Window in which an OAuth-created account counts as "created by this sign-in". */
export const NEW_ACCOUNT_WINDOW_MS = 2 * 60 * 1000;

/** True when the error Supabase returned means "sign-ups are disabled". */
export function isSignupsDisabledError(description: string | null | undefined): boolean {
  if (!description) return false;
  return /sign[\s-]?ups?\s+(are\s+)?not\s+allowed|signups?\s+disabled/i.test(description);
}

/**
 * True when `createdAt` is within NEW_ACCOUNT_WINDOW_MS of `now`, i.e. the
 * account was most likely created by the sign-in being handled. Unparseable or
 * missing timestamps return false: an existing user is never locked out
 * because of odd metadata.
 */
export function isJustCreatedAccount(
  createdAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!createdAt) return false;
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  const age = now - created;
  return age >= -60_000 && age < NEW_ACCOUNT_WINDOW_MS;
}
