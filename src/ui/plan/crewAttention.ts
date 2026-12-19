import type { DaySummary } from '../../core/tally';
export type CrewAttention = { caches: number; tallyDiscrepancies: number; missingTallies: number };
/** Missing tallies are expected during the day, separate from a discrepancy already flagged. */
export function crewAttention(summary: Pick<DaySummary, 'caches' | 'planters'>): CrewAttention {
  return {
    caches: summary.caches.filter(c => c.flags.some(flag => flag !== 'Nothing dropped yet')).length,
    tallyDiscrepancies: summary.planters.filter(p => p.flags.some(flag => flag !== 'No tally yet')).length,
    missingTallies: summary.planters.filter(p => p.flags.includes('No tally yet')).length,
  };
}
