import { after } from 'next/server';

/**
 * Runs work that shouldn't delay the response but must still finish.
 *
 * On Cloudflare Workers a promise nobody awaits is cancelled as soon as the
 * response is sent, so "fire and forget" writes are silently lost. `after()`
 * keeps the Worker alive until the task settles.
 */
export function runAfterResponse(task: () => PromiseLike<unknown>): void {
  const run = async () => {
    await task();
  };
  try {
    after(run);
  } catch {
    // Outside a request (unit tests, scripts) there is nothing to wait for.
    void run();
  }
}
