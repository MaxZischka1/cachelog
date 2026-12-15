import type { DayString, PlanContent, PlanVersion } from '../types';

export interface DayPlan {
  /** The published version the day's numbers are read against. */
  source: PlanVersion;
  /** Its content, re-dated to the day asked for so that day's log entries line up. */
  content: PlanContent;
  /** False when no version was published for that day and a neighbouring one stands in. */
  exact: boolean;
}

/**
 * The plan a day's tallies and drops belong to: the newest version for that day, else the newest
 * one for the nearest earlier day, else the first one there is. Without this, tomorrow's plan
 * published tonight would re-assign today's trees. Prices live on the block and are not versioned.
 */
export function planForDay(versions: readonly PlanVersion[], day: DayString): DayPlan | null {
  const ordered = [...versions].sort((a, b) => a.content.day.localeCompare(b.content.day) || a.version - b.version);
  if (ordered.length === 0) return null;
  const source = ordered.filter((v) => v.content.day <= day).pop() ?? ordered[0];
  return { source, content: { ...source.content, day }, exact: source.content.day === day };
}
