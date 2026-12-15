const MAX_AGE_MS = 10_000;
const MAX_ACCURACY_M = 25;

/**
 * Is this fix good enough to save a pin without asking? A newly started watch can deliver the
 * phone's last known position first, which may be minutes old and from the landing.
 */
export function pinFixOk(fix: { accuracyM: number | null; timestamp: number | null }, openedAt: number): boolean {
  return fix.timestamp != null && fix.accuracyM != null && fix.timestamp >= openedAt - MAX_AGE_MS && fix.accuracyM <= MAX_ACCURACY_M;
}
