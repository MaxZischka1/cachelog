import type { PlanVersion } from './types';

/** A publication can arrive out of order, including a revision to an earlier shift. */
export function effectivePlan(versions: readonly PlanVersion[], day: string): PlanVersion | undefined {
  let best: PlanVersion | undefined;
  for (const version of versions) {
    const date = version.content.day;
    if (date > day) continue;
    if (!best || date > best.content.day || (date === best.content.day && version.version > best.version)) best = version;
  }
  return best;
}
