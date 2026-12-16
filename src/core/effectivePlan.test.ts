import { MemoryStore } from '../db/memoryStore';
import { loadPlanPrices } from './planPrices';
import { effectivePlan } from './effectivePlan';
import { emptyPlan } from './plan';
import type { PlanVersion } from './types';

function plan(day: string, version: number): PlanVersion {
  return { version, author: 'Boss', blockId: 'a', parentVersion: version - 1 || null,
    publishedAt: day, content: emptyPlan('a', day) };
}
const today = '2026-05-03';
const morning = plan(today, 1);
const tomorrow = plan('2026-05-04', 2);
const revision = plan(today, 3);
const older = plan('2026-05-01', 4);

test('a future-only block has no active shift', () => {
  expect(effectivePlan([], today)).toBeUndefined();
  expect(effectivePlan([tomorrow], today)).toBeUndefined();
});
test('tomorrow can download early and a late revision still updates the right day', () => {
  const versions = [revision, tomorrow, morning, older];
  expect(effectivePlan(versions, today)).toBe(revision);
  expect(effectivePlan(versions, '2026-05-04')).toBe(tomorrow);
  expect(effectivePlan(versions, '2026-05-05')).toBe(tomorrow);
  expect(effectivePlan(versions, '2026-05-02')).toBe(older);
});

test('tomorrow’s rate does not change today’s earnings or the prior day', async () => {
  const store = new MemoryStore();
  const block = { id: 'a', name: 'Site', createdAt: today, layers: [], emergency: {}, pricesCents: { Sx: 30 } };
  await store.saveBlock(block);
  for (const [version, price] of [[morning, 15], [tomorrow, 30], [revision, 18]] as const) {
    await store.addVersion(version);
    await store.syncSet('block:a:received:' + version.version, JSON.stringify({ ...block, pricesCents: { Sx: price } }));
  }
  const prices = await loadPlanPrices(store);
  expect(prices('a', today)?.pricesCents.Sx).toBe(18);
  expect(prices('a', '2026-05-04')?.pricesCents.Sx).toBe(30);
});
