import type { DayString, PlanVersion } from '../types';
import { planForDay } from './planForDay';
import { samplePlan } from './testFixtures';

const v = (version: number, day: DayString): PlanVersion => ({
  blockId: 'b1',
  version,
  parentVersion: version > 1 ? version - 1 : null,
  publishedAt: `2026-05-${10 + version}T18:00:00.000Z`,
  author: 'Max',
  content: { ...samplePlan(), day },
});

describe('planForDay', () => {
  test("tonight's tallies use today's plan, not tomorrow's", () => {
    const r = planForDay([v(1, '2026-05-12'), v(2, '2026-05-13')], '2026-05-12');
    expect(r).toMatchObject({ source: { version: 1 }, exact: true });
  });

  test('the newest version published for that day wins, in any list order', () => {
    const r = planForDay([v(3, '2026-05-13'), v(2, '2026-05-12'), v(1, '2026-05-12')], '2026-05-12');
    expect(r).toMatchObject({ source: { version: 2 }, exact: true });
  });

  test('a day without its own plan keeps the one in force from the nearest earlier day', () => {
    const r = planForDay([v(1, '2026-05-10'), v(2, '2026-05-12'), v(3, '2026-05-15')], '2026-05-13');
    expect(r).toMatchObject({ source: { version: 2 }, exact: false });
  });

  test('before the first plan, the earliest one is used and marked', () => {
    const r = planForDay([v(2, '2026-05-15'), v(1, '2026-05-12')], '2026-05-01');
    expect(r).toMatchObject({ source: { version: 1 }, exact: false });
  });

  test('re-dates the content to the day asked for without changing the version', () => {
    const versions = [v(1, '2026-05-10')];
    expect(planForDay(versions, '2026-05-11')?.content.day).toBe('2026-05-11');
    expect(versions[0].content.day).toBe('2026-05-10');
  });

  test('nothing published', () => {
    expect(planForDay([], '2026-05-12')).toBeNull();
  });
});
