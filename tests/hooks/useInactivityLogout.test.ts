import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useInactivityLogout } from '@/lib/hooks/useInactivityLogout';
import { recordSharedActivity } from '@/lib/utils/sharedActivity';

describe('useInactivityLogout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('triggers timeout when enabled and no activity occurs', () => {
    const onTimeout = vi.fn();

    renderHook(() =>
      useInactivityLogout({
        enabled: true,
        timeoutMs: 1000,
        onTimeout,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('resets timer when user activity occurs', () => {
    const onTimeout = vi.fn();

    renderHook(() =>
      useInactivityLogout({
        enabled: true,
        timeoutMs: 1000,
        onTimeout,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event('mousemove'));
      vi.advanceTimersByTime(800);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it('does not trigger timeout when disabled', () => {
    const onTimeout = vi.fn();

    renderHook(() =>
      useInactivityLogout({
        enabled: false,
        timeoutMs: 1000,
        onTimeout,
      }),
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onTimeout).not.toHaveBeenCalled();
  });

  it('stays signed in while the student is active in another tab or in Sylla', () => {
    const onTimeout = vi.fn();
    renderHook(() => useInactivityLogout({ enabled: true, timeoutMs: 60_000, onTimeout }));

    act(() => {
      vi.advanceTimersByTime(40_000);
      recordSharedActivity(); // written by the other tab
      vi.advanceTimersByTime(59_000);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});

describe('inactivity message', () => {
  it('states the real 30-minute timeout in every language', () => {
    expect(readFileSync('app/client-layout.tsx', 'utf8')).toContain(
      'inactivityTimeoutMs = 30 * 60 * 1000',
    );
    for (const locale of readdirSync('locales')) {
      const file = `locales/${locale}/translations.json`;
      if (!existsSync(file)) continue;
      const text = JSON.parse(readFileSync(file, 'utf8')).sessionExpiredInactivity;
      expect(text, locale).toContain('30');
    }
  });
});
