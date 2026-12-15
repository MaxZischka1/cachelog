import { planterChanges } from './planterChanges';
import { samplePlan } from './testFixtures';

test('surfaces a reassignment, new cache notes and shared hazards, excluding another planter’s private assignment', () => {
  const before = samplePlan();
  const after = samplePlan();
  after.assignments[0].cacheId = 'c2';
  after.assignments[1].cacheId = 'c1';
  after.caches[1].notes = 'Upper landing';
  after.hazards[0].note = 'Wasps at road';
  const changes = planterChanges(before, after, 'p1');
  expect(changes.map((c) => c.kind)).toEqual(['assignment-changed', 'cache-notes', 'hazard-changed']);
  expect(changes[0].ids[0]).toBe('p1');
});
