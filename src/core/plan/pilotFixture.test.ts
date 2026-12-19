import { pilotFixture } from './pilotFixture';
import { dayProgress, daySummary } from '../tally';
import { readersFor } from '../tally/receipts';
import { makePlanFile, parsePlanFile, serializePlanFile } from './planFile';
import { sumCounts } from '../tally/util';

test('fictional pilot day matches the marketing demo and exercises real tally logic', () => {
  const { block, version, log } = pilotFixture();
  expect(version.content.planters).toHaveLength(18);
  expect(version.content.pieces).toHaveLength(10);
  expect(version.content.caches).toHaveLength(6);
  expect(version.content.assignments).toHaveLength(18);
  const progress = dayProgress([version], log, block.id, version.content.day, 'demo-boss')!;
  expect(progress.bagged).toMatchObject({ trees: 42850, reporting: 15, roster: 18 });
  expect(readersFor(version, log).size).toBe(16);
  const summary = daySummary(version.content, block, log);
  expect(sumCounts(summary.caches[2].remaining)).toBe(350);
  expect(summary.planters[0].flags).toContain('Tallied 240 fewer than bagged');
  expect(parsePlanFile(serializePlanFile(makePlanFile(block, version))).version).toEqual(version);
});
