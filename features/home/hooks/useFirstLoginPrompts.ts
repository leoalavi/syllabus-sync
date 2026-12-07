'use client';

import { useEffect, useRef } from 'react';
import { useNotificationPreferencesStore } from '@/lib/store/notificationPreferencesStore';
import { logger } from '@/lib/logger';

/**
 * Fires **once** after a fresh login/onboarding completion to prompt the user for
 * the browser's notification permission.
 *
 * The trigger is a sessionStorage flag (`PROMPT_FLAG`) set by the login success
 * handler and the onboarding completion handler right before they redirect to
 * `/home`. Using sessionStorage means:
 *   - The prompt only fires once per login (survives the full-page redirect,
 *     dies when the tab closes).
 *   - Returning users who just open /home in a new tab are NOT prompted again.
 *
 * When the user grants notification permission, we immediately call
 * `setPushEnabled(true)` on the notification preferences store. That store
 * already handles the server-side persist + push subscription + flipping the
 * "Push notifications" toggle in Settings → General, so the Settings screen
 * reflects the new state on next visit with zero extra wiring.
 *
 * Location is deliberately not requested here: the Campus map and the weather
 * widget ask when the student chooses to use it.
 */
const PROMPT_FLAG = 'syllabus-sync:pending-login-prompts';

export function useFirstLoginPrompts(): void {
  const setPushEnabled = useNotificationPreferencesStore((s) => s.setPushEnabled);
  const hasRunRef = useRef(false);

  useEffect(() => {
    if (hasRunRef.current) return;
    if (typeof window === 'undefined') return;

    let pending: string | null = null;
    try {
      pending = sessionStorage.getItem(PROMPT_FLAG);
    } catch {
      // sessionStorage unavailable (private mode / SSR) — nothing to do
      return;
    }

    if (pending !== '1') return;

    hasRunRef.current = true;
    try {
      sessionStorage.removeItem(PROMPT_FLAG);
    } catch {
      /* ignore — flag will simply re-fire next login, which is fine */
    }

    // Fresh login detected → force-rehydrate notification preferences from the
    // server for the *currently* authenticated user. This covers the
    // logout→login-in-same-tab path, where `useNotificationScheduler`'s
    // `initializedRef` has already flipped to true and would otherwise keep
    // the previous user's in-memory prefs (pushEnabled, per-type toggles,
    // reminder timings) around until a hard refresh. `resetAllStores()` on
    // logout clears the old state; this line reloads the new user's state.
    void useNotificationPreferencesStore.getState().initialize();

    // Not awaited, so Home renders immediately.
    void promptNotifications(setPushEnabled);
  }, [setPushEnabled]);
}

async function promptNotifications(
  setPushEnabled: (enabled: boolean) => Promise<boolean>,
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;

  // Don't re-prompt if the user has already made a choice (granted or denied).
  // The browser would just return the cached result, but skipping the call
  // avoids a spurious setPushEnabled(true) that would turn the toggle back on
  // after the user deliberately turned it off.
  if (Notification.permission !== 'default') return;

  try {
    // Route through setPushEnabled so the whole chain runs: request permission
    // → subscribe to push → persist `push_notifications: true` on the server →
    // update the zustand store (which the Settings toggle reads from).
    await setPushEnabled(true);
  } catch (error) {
    logger.warn('First-login notification prompt failed', error);
  }
}

/**
 * Marks the first-login prompt as pending. Call this from login success
 * handlers and the onboarding-complete handler, immediately before redirecting
 * to `/home`. Safe to call from server actions' client callers or any client
 * context.
 */
export function markFirstLoginPromptsPending(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(PROMPT_FLAG, '1');
  } catch {
    /* ignore — sessionStorage unavailable (e.g. strict private mode) */
  }
}
