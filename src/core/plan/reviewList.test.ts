import type { PlanContent } from '../types';
import { carriedNotes, crewLines, otherChanges } from './reviewList';

const base = (over: Partial<PlanContent> = {}): PlanContent => ({
  day: '2026-12-17',
  planters: [{ id: 'sam', name: 'Sam Ortiz' }, { id: 'lee', name: 'Lee Park' }],
  pieces: [{ id: 'p1', name: 'Piece 1', polygon: [] }],
  caches: [{ id: 'c1', name: 'Cache 1', position: [0, 0], trees: [] }],
  assignments: [{ planterId: 'sam', pieceId: 'p1', cacheId: 'c1' }],
  hazards: [],
  ...over,
} as PlanContent);

describe('crewLines', () => {
  it('lists each planter with where they go and what is new', () => {
    const last = base({ assignments: [{ planterId: 'sam', pieceId: 'p1' }] });
    expect(crewLines(base(), last)).toEqual([
      { planterId: 'sam', name: 'Sam Ortiz', where: 'Piece 1, Cache 1', changed: true },
      { planterId: 'lee', name: 'Lee Park', where: 'Not placed yet', changed: false },
    ]);
  });
  it('marks everyone new on a first plan', () => {
    expect(crewLines(base(), null).every((l) => l.changed)).toBe(true);
  });
});

describe('otherChanges', () => {
  it('drops assignment changes', () => {
    const out = otherChanges([
      { kind: 'assignment-changed', text: 'Sam: Piece 1', ids: [] },
      { kind: 'cache-added', text: 'Cache 2 added', ids: [] },
    ]);
    expect(out.map((c) => c.kind)).toEqual(['cache-added']);
  });
});

describe('carriedNotes', () => {
  it('flags a note copied onto a new day', () => {
    const last = base({ day: '2026-12-16', notes: 'Truck at 6:15' });
    expect(carriedNotes(base({ notes: 'Truck at 6:15' }), last)).toBe('Truck at 6:15');
    expect(carriedNotes(base({ notes: 'Truck at 7' }), last)).toBeUndefined();
    expect(carriedNotes(base({ day: '2026-12-16', notes: 'Truck at 6:15' }), last)).toBeUndefined();
  });
});
