export type BagStart = 'ok' | 'busy' | 'repeat';

/** A tap this soon after a refused one is a bounce, not a decision. */
const BOUNCE_MS = 600;

/**
 * Stops one wet-screen or gloved double tap from logging a bag-up twice. A refused repeat says so,
 * and a deliberate tap a moment later goes through, so two real identical bag-ups are never lost.
 * A phone clock that jumps backwards never blocks a bag-up.
 */
export function createBagGuard(windowMs = 2500) {
  let inFlight: string | undefined;
  let last: { key: string; at: number } | undefined;
  let refused: { key: string; at: number } | undefined;
  return {
    begin(key: string, now: number): BagStart {
      if (inFlight !== undefined) return 'busy';
      const sinceSaved = last ? now - last.at : Infinity;
      if (last && last.key === key && sinceSaved >= 0 && sinceSaved < windowMs) {
        const sinceRefused = refused && refused.key === key ? now - refused.at : -1;
        if (sinceRefused >= BOUNCE_MS) {
          refused = undefined;
        } else {
          if (!refused || refused.key !== key || sinceRefused < 0) refused = { key, at: now };
          return 'repeat';
        }
      }
      inFlight = key;
      return 'ok';
    },
    end(saved: boolean, now: number) {
      if (saved && inFlight !== undefined) {
        last = { key: inFlight, at: now };
        refused = undefined;
      }
      inFlight = undefined;
    },
    /** After an undo or a void the same bag-up may be logged again at once. */
    reset() {
      last = undefined;
      refused = undefined;
    },
  };
}
