'use client';

import { useEffect, useRef } from 'react';
import { lastSharedActivity, recordSharedActivity } from '@/lib/utils/sharedActivity';

/** How often activity is shared with the student's other tabs. */
const SHARE_EVERY_MS = 5_000;

type UseInactivityLogoutOptions = {
  enabled: boolean;
  timeoutMs?: number;
  onTimeout: () => void;
};

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'mousedown',
  'mousemove',
  'keydown',
  'scroll',
  'touchstart',
  'pointerdown',
];

export function useInactivityLogout({
  enabled,
  timeoutMs = 30 * 60 * 1000,
  onTimeout,
}: UseInactivityLogoutOptions): void {
  const timeoutRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);
  const onTimeoutRef = useRef(onTimeout);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    triggeredRef.current = false;

    const clearTimer = () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const armTimer = (delayMs = timeoutMs) => {
      clearTimer();
      timeoutRef.current = window.setTimeout(() => {
        if (triggeredRef.current) return;
        // Active in another tab (or in Sylla)? Wait out the rest instead.
        const last = lastSharedActivity();
        const idleMs = last === null ? timeoutMs : Date.now() - last;
        if (idleMs < timeoutMs) {
          armTimer(timeoutMs - idleMs);
          return;
        }
        triggeredRef.current = true;
        onTimeoutRef.current();
      }, delayMs);
    };

    let sharedAt = 0;
    const shareActivity = () => {
      const now = Date.now();
      if (now - sharedAt < SHARE_EVERY_MS) return;
      sharedAt = now;
      recordSharedActivity(now);
    };

    const handleActivity = () => {
      if (triggeredRef.current) return;
      shareActivity();
      armTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleActivity();
      }
    };

    shareActivity();
    armTimer();
    const listenerOptions: AddEventListenerOptions = { passive: true };
    ACTIVITY_EVENTS.forEach((eventName) =>
      window.addEventListener(eventName, handleActivity, listenerOptions),
    );
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimer();
      ACTIVITY_EVENTS.forEach((eventName) => window.removeEventListener(eventName, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, timeoutMs]);
}
