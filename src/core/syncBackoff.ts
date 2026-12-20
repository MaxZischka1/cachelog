/**
 * How long the open app waits before trying to sync again. Out of signal every try waits for the
 * network to time out, so failed tries space out: 45 seconds, doubling up to 15 minutes. Coming
 * back to the app, a manual sync or a clean pass starts the schedule again.
 */
export const SYNC_RETRY_MS = 45 * 1000;
export const SYNC_RETRY_MAX_MS = 15 * 60 * 1000;

/** The wait after `failures` failed tries in a row (0 after a clean pass). */
export function syncRetryDelay(failures: number): number {
  const n = failures > 0 ? Math.floor(failures) : 0;
  // 2^5 already passes the cap; stopping there keeps the number small.
  return Math.min(SYNC_RETRY_MS * 2 ** Math.min(Math.max(n - 1, 0), 5), SYNC_RETRY_MAX_MS);
}
