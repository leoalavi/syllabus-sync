import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/hooks/useTypedTranslation', () => ({
  useTypedTranslation: () => ({ t: (key: string) => key }),
}));
const apiRequest = vi.fn();
vi.mock('@/lib/utils/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/utils/api')>()),
  apiRequest: (...args: unknown[]) => apiRequest(...args),
}));

import DataLoadErrorBanner from '@/components/layout/DataLoadErrorBanner';
import { useDeadlinesStore } from '@/lib/store/deadlinesStore';
import { useUnitsStore } from '@/lib/store/unitsStore';

describe('data load failures are visible, not shown as "all caught up"', () => {
  beforeEach(() => {
    useDeadlinesStore.getState().reset();
    useUnitsStore.getState().reset();
    apiRequest.mockReset();
  });

  it('marks a store as failed on a server error, and clears it on success', async () => {
    apiRequest.mockRejectedValueOnce(new Error('500: Internal Server Error'));
    await act(() => useDeadlinesStore.getState().loadDeadlines());
    expect(useDeadlinesStore.getState().loadFailed).toBe(true);

    apiRequest.mockResolvedValueOnce([]);
    await act(() => useDeadlinesStore.getState().forceRefresh());
    expect(useDeadlinesStore.getState().loadFailed).toBe(false);
  });

  it('does not flag a signed-out (401) response as a failure', async () => {
    apiRequest.mockRejectedValueOnce(new Error('401: Unauthorized'));
    await act(() => useDeadlinesStore.getState().loadDeadlines());
    expect(useDeadlinesStore.getState().loadFailed).toBe(false);
  });

  it('shows an alert with Retry only while something failed, and retries just that store', async () => {
    const { rerender } = render(<DataLoadErrorBanner />);
    expect(screen.queryByRole('alert')).toBeNull();

    act(() => useDeadlinesStore.setState({ loadFailed: true }));
    rerender(<DataLoadErrorBanner />);
    expect(screen.getByRole('alert')).toHaveTextContent('dataLoadFailed');

    apiRequest.mockResolvedValueOnce([]);
    await userEvent.click(screen.getByRole('button', { name: /retry/ }));
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest.mock.calls[0][0]).toBe('/api/deadlines');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
