import { SYNC_RETRY_MAX_MS, SYNC_RETRY_MS, syncRetryDelay } from './syncBackoff';

test('a clean pass and the first failure wait the normal 45 seconds', () => {
  expect(SYNC_RETRY_MS).toBe(45000);
  expect(syncRetryDelay(0)).toBe(45000);
  expect(syncRetryDelay(1)).toBe(45000);
});

test('failures in a row double the wait up to 15 minutes', () => {
  const minutes = [1, 2, 3, 4, 5, 6, 7, 8, 20].map(n => syncRetryDelay(n) / 1000);
  expect(minutes).toEqual([45, 90, 180, 360, 720, 900, 900, 900, 900]);
  expect(SYNC_RETRY_MAX_MS).toBe(15 * 60 * 1000);
  expect(syncRetryDelay(1e9)).toBe(SYNC_RETRY_MAX_MS);
});

test('odd counts never shorten or break the schedule', () => {
  expect(syncRetryDelay(-3)).toBe(45000);
  expect(syncRetryDelay(Number.NaN)).toBe(45000);
  expect(syncRetryDelay(Infinity)).toBe(SYNC_RETRY_MAX_MS);
  expect(syncRetryDelay(2.7)).toBe(90000);
});
