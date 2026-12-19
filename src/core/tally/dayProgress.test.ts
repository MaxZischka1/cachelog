import { sampleVersion, samplePlan } from '../plan/testFixtures';
import type { LogEntry } from '../types';
import { dayProgress } from './dayProgress';

const DAY = '2026-05-12';
const BOSS = 'boss-phone';

const base = (id: string, over: Partial<LogEntry> = {}) => ({
  id,
  blockId: 'blk1',
  day: DAY,
  createdAt: `${DAY}T15:00:00.000Z`,
  deviceId: 'planter-phone',
  author: 'Jess',
  ...over,
});

const bag = (id: string, planterId: string, count: number, over: Record<string, unknown> = {}) =>
  ({ ...base(id), type: 'bagup', planterId, cacheId: 'c1', trees: [{ species: 'Sx', count }], ...over }) as LogEntry;

const other = (id: string, type: string, fields: Record<string, unknown>) => ({ ...base(id), type, ...fields }) as unknown as LogEntry;

const run = (log: LogEntry[], versions = [sampleVersion()], day = DAY) => dayProgress(versions, log, 'blk1', day, BOSS)!;

describe('dayProgress', () => {
  test('nothing published: nothing to measure against', () => {
    expect(dayProgress([], [], 'blk1', DAY, BOSS)).toBeNull();
  });

  test('empty log: no trees and everyone still to come', () => {
    const p = run([]);
    expect(p.bagged).toEqual({ trees: 0, reporting: 0, roster: 2, offList: 0, newest: undefined });
    expect(p.silent.map((x) => x.name)).toEqual(['Jess', 'Sam']);
    expect(p.pins).toEqual({ open: 0, newest: undefined });
    expect(p.pieces).toEqual({ done: 0, total: 2, lastMark: undefined });
  });

  test('adds the day’s bag-ups and keeps the newest time they were logged', () => {
    const p = run([
      bag('a', 'p1', 200, { createdAt: `${DAY}T22:40:00.000Z` }),
      bag('b', 'p1', 300, { createdAt: `${DAY}T16:00:00.000Z` }),
    ]);
    expect(p.bagged).toMatchObject({ trees: 500, reporting: 1, roster: 2, newest: `${DAY}T22:40:00.000Z` });
    expect(p.silent.map((x) => x.name)).toEqual(['Sam']);
  });

  test('compares times as instants, not text', () => {
    const p = run([
      bag('a', 'p1', 1, { createdAt: `${DAY}T16:00:00.000Z` }),
      bag('b', 'p2', 1, { createdAt: `${DAY}T10:30:00-07:00` }),
    ]);
    expect(p.bagged.newest).toBe(`${DAY}T10:30:00-07:00`);
  });

  test('ignores voided bag-ups in the count, but the planter was still heard from', () => {
    const p = run([bag('a', 'p1', 200), other('v', 'void', { targetId: 'a', reason: 'twice' })]);
    expect(p.bagged).toMatchObject({ trees: 0, reporting: 0, newest: undefined });
    expect(p.silent.map((x) => x.name)).toEqual(['Sam']);
  });

  test('ignores other days and other blocks', () => {
    const p = run([bag('a', 'p1', 200, { day: '2026-05-11' }), bag('b', 'p2', 100, { blockId: 'blk2' })]);
    expect(p.bagged.trees).toBe(0);
    expect(p.silent).toHaveLength(2);
  });

  test('counts trees from someone not on the list without inflating the list count', () => {
    const p = run([bag('a', 'p1', 200), bag('b', 'stranger', 100)]);
    expect(p.bagged).toMatchObject({ trees: 300, reporting: 1, roster: 2, offList: 1 });
  });

  test('a tally typed in by the boss is not word from the planter', () => {
    const p = run([other('t', 'tally', { planterId: 'p1', pieceId: 'pc1', trees: [{ species: 'Sx', count: 900 }], deviceId: BOSS })]);
    expect(p.bagged.trees).toBe(0);
    expect(p.silent).toHaveLength(2);
  });

  test('entries made on this phone are not word from the planter', () => {
    const p = run([other('n', 'pin', { planterId: 'p1', kind: 'note', position: [0, 0], deviceId: BOSS })]);
    expect(p.silent).toHaveLength(2);
  });

  test('a pin, a piece update or a plan confirmation counts as heard from', () => {
    expect(run([other('n', 'pin', { planterId: 'p1', kind: 'note', position: [0, 0] })]).silent.map((x) => x.id)).toEqual(['p2']);
    expect(run([other('s', 'piece-status', { planterId: 'p2', pieceId: 'pc2', status: 'in-progress' })]).silent.map((x) => x.id)).toEqual(['p1']);
    expect(run([other('r', 'plan-read', { planterId: 'p2', version: 1, publishedAt: 'x' })]).silent.map((x) => x.id)).toEqual(['p1']);
  });

  test('open pins carry over from earlier days; resolved ones drop out', () => {
    const p = run([
      other('old', 'pin', { kind: 'hazard', position: [0, 0], day: '2026-05-10', createdAt: '2026-05-10T10:00:00.000Z' }),
      other('new', 'pin', { kind: 'note', position: [0, 0], author: 'Sam' }),
      other('gone', 'pin', { kind: 'note', position: [0, 0] }),
      other('fix', 'pin-resolved', { pinId: 'gone' }),
    ]);
    expect(p.pins.open).toBe(2);
    expect(p.pins.newest?.id).toBe('new');
  });

  test('pieces marked done, including on earlier days, with the latest mark', () => {
    const p = run([
      other('a', 'piece-status', { pieceId: 'pc1', status: 'complete', day: '2026-05-11', createdAt: '2026-05-11T20:00:00.000Z' }),
      other('b', 'piece-status', { pieceId: 'pc2', status: 'in-progress', author: 'Sam' }),
      other('c', 'piece-status', { pieceId: 'removed', status: 'complete', createdAt: `${DAY}T23:00:00.000Z` }),
    ]);
    expect(p.pieces).toMatchObject({ done: 1, total: 2 });
    expect(p.pieces.lastMark?.id).toBe('b');
  });

  test('tomorrow’s plan published tonight does not replace today’s list', () => {
    const tomorrow = sampleVersion(2, { ...samplePlan(), day: '2026-05-13', planters: [{ id: 'p9', name: 'New' }], pieces: [] });
    const p = run([bag('a', 'p1', 200)], [sampleVersion(1), tomorrow]);
    expect(p.source.version).toBe(1);
    expect(p.exact).toBe(true);
    expect(p.bagged).toMatchObject({ reporting: 1, roster: 2, offList: 0 });
    expect(p.pieces.total).toBe(2);
  });

  test('fallback plan reports piece marks as of the viewed day, not the publication day', () => {
    const yesterday = sampleVersion(1, { ...samplePlan(), day: '2026-05-11' });
    const p = run([other('today', 'piece-status', { pieceId: 'pc1', status: 'complete' }),
      other('future', 'piece-status', { pieceId: 'pc2', status: 'complete', day: '2026-05-13' })], [yesterday]);
    expect(p.exact).toBe(false);
    expect(p.pieces.done).toBe(1);
  });

  test('says when another day’s plan is standing in', () => {
    const p = run([], [sampleVersion()], '2026-05-14');
    expect(p.exact).toBe(false);
    expect(p.source.content.day).toBe(DAY);
  });
});
