import { crewAttention } from './crewAttention';
import type { DaySummary } from '../../core/tally';
test('counts distinct affected people and caches, not the number of warning strings', () => {
  const summary = { caches: [{ flags: ['Nothing dropped yet'] }, { flags: ['Bagged more Sx than dropped', 'Cache is not in the plan'] }],
    planters: [{ flags: ['No tally yet'] }, { flags: ['Tallied 80 fewer than bagged', 'No price for Sx'] }, { flags: [] }] } as Pick<DaySummary, 'caches' | 'planters'>;
  expect(crewAttention(summary)).toEqual({ caches: 1, tallyDiscrepancies: 1, missingTallies: 1 });
});
