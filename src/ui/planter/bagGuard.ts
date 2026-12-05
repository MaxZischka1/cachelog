export type BagStart = 'ok' | 'busy' | 'repeat';

/**
 * Stops one wet-screen or gloved double tap from logging a bag-up twice. Filling a second identical
 * bag-up takes far longer than the window, so a real one is never refused.
 */
export function createBagGuard(windowMs = 2500) {
  let inFlight: string | undefined;
  let last: { key: string; at: number } | undefined;
  return {
    begin(key: string, now: number): BagStart {
      if (inFlight !== undefined) return 'busy';
      if (last && last.key === key && now - last.at < windowMs) return 'repeat';
      inFlight = key;
      return 'ok';
    },
    end(saved: boolean, now: number) {
      if (saved && inFlight !== undefined) last = { key: inFlight, at: now };
      inFlight = undefined;
    },
    /** After an undo the same bag-up may be logged again at once. */
    reset() {
      last = undefined;
    },
  };
}
