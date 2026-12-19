/** Keep four large choices; swap the last standard preset for a recent custom load. */
export const STANDARD_LOADS = [100, 200, 300, 400] as const;
export function loadPresets(recent?: number): readonly number[] {
  if (recent === undefined || !Number.isSafeInteger(recent) || recent <= 0 || recent > 999_999_999 ||
      STANDARD_LOADS.some(n => n === recent)) return STANDARD_LOADS;
  return [...STANDARD_LOADS.slice(0, 3), recent].sort((a, b) => a - b);
}
