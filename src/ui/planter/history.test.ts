import { emptyPlan } from '../../core/plan';
import { makeEntry, voidEntry } from '../../core/tally';
import { historyDays, type SavedPlan } from './history';

const day = '2026-05-03';
const ctx = { day, blockId: 'a', deviceId: 'phone', author: 'Sam' };
const trees = [{ species: 'Pl', count: 110 }, { species: 'Sx', count: 90 }];
const bag = makeEntry('bagup', { planterId: 'sam', cacheId: 'landing', trees }, ctx);

function plan(date: string, version = 1): SavedPlan {
  return { name: 'Cedar', version: {
    blockId: 'a', version, publishedAt: date, parentVersion: version === 1 ? null : version - 1,
    content: emptyPlan('a', date), author: 'Boss',
  } };
}

test('empty history does not fabricate a day', () => {
  expect(historyDays([], [], undefined, day)).toEqual([]);
});

test('retains earlier versions together on their plan date and leaves future plans out', () => {
  const plans = [plan('2026-05-04', 4), plan(day, 3), plan(day, 2), plan('2025-05-03')];
  const result = historyDays(plans, [], undefined, day);
  expect(result.map(d => d.day)).toEqual([day, '2025-05-03']);
  expect(result[0].plans).toEqual(plans.slice(1, 3));
  expect(result[0].entries).toEqual([]);
});

test('combines personal logs across blocks, trims corrections, and keeps tallies separate', () => {
  const tally = makeEntry('tally', { planterId: 'sam', pieceId: 'west', trees }, ctx);
  const correction = voidEntry(bag, 'duplicate', ctx);
  const log = [bag, { ...bag, id: 'b', blockId: 'b' }, { ...bag, id: 'c', planterId: 'jo' }, tally, correction];
  expect(historyDays([], log, 'sam', day)[0]).toMatchObject({ bagged: 200, tallied: 200 });
  expect(historyDays([], log, undefined, day)).toEqual([]);
  expect(historyDays([], [...log, voidEntry(correction, 'restore', ctx)], 'sam', day)[0].bagged).toBe(400);
});
