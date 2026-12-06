import type { PlanContent } from '../../core/types';
import { copyCrew, crewByNeed, inheritedPiece, parseNames, addPlanters, togglePlanterOnCache, togglePlanterOnPiece } from './crewEdits';

const square = (x: number): [number, number][] => [[x, 0], [x + 0.001, 0], [x + 0.001, 0.001], [x, 0.001]];

const plan = (over: Partial<PlanContent> = {}): PlanContent => ({
  blockId: 'b',
  day: '2026-12-05',
  caches: [
    { id: 'c-west', name: 'Cache 1', position: [0, 0], trees: [] },
    { id: 'c-east', name: 'Cache 2', position: [0.01, 0], trees: [] },
  ],
  pieces: [
    { id: 'west', name: 'Piece 1', polygon: square(0) },
    { id: 'east', name: 'Piece 2', polygon: square(0.01) },
  ],
  hazards: [],
  planters: [{ id: 'sam', name: 'Sam' }],
  assignments: [],
  ...over,
});

const only = (c: PlanContent) => c.assignments.find((a) => a.planterId === 'sam');

describe('togglePlanterOnPiece', () => {
  it('assigns the piece with its nearest cache', () => {
    expect(only(togglePlanterOnPiece('sam', 'east')(plan()))).toEqual({ planterId: 'sam', pieceId: 'east', cacheId: 'c-east' });
  });
  it('moves an automatically chosen cache along with the planter', () => {
    const c = togglePlanterOnPiece('sam', 'east')(togglePlanterOnPiece('sam', 'west')(plan()));
    expect(only(c)?.cacheId).toBe('c-east');
  });
  it('keeps a cache the boss chose by hand', () => {
    const start = plan({ assignments: [{ planterId: 'sam', pieceId: 'west', cacheId: 'c-east' }] });
    const c = togglePlanterOnPiece('sam', 'east')(togglePlanterOnPiece('sam', 'west')(togglePlanterOnPiece('sam', 'west')(start)));
    expect(only(togglePlanterOnPiece('sam', 'east')(start))?.cacheId).toBe('c-east');
    expect(c.assignments).toHaveLength(1);
  });
  it('tapping a selected planter again takes them off, with the automatic cache', () => {
    const c = togglePlanterOnPiece('sam', 'west')(togglePlanterOnPiece('sam', 'west')(plan()));
    expect(c.assignments).toEqual([]);
  });
});

describe('togglePlanterOnCache', () => {
  it('sets and clears the cache without touching the piece', () => {
    const start = plan({ assignments: [{ planterId: 'sam', pieceId: 'west' }] });
    const on = togglePlanterOnCache('sam', 'c-east')(start);
    expect(only(on)).toEqual({ planterId: 'sam', pieceId: 'west', cacheId: 'c-east' });
    expect(only(togglePlanterOnCache('sam', 'c-east')(on))).toEqual({ planterId: 'sam', pieceId: 'west' });
  });
});

describe('adding crew', () => {
  it('splits a pasted list on commas and new lines', () => {
    expect(parseNames(' Jess, Kai\nPriya ,\n\n')).toEqual(['Jess', 'Kai', 'Priya']);
  });
  it('skips names already on the roster or repeated in the list', () => {
    let n = 0;
    const c = addPlanters(['sam', 'Kai', 'kai'], () => `id${++n}`)(plan());
    expect(c.planters.map((p) => p.name)).toEqual(['Sam', 'Kai']);
  });
  it('copies another roster keeping ids, so phones and tallies still match', () => {
    const c = copyCrew([{ id: 'sam', name: 'Sam' }, { id: 'kai', name: 'Kai' }])(plan());
    expect(c.planters.map((p) => p.id)).toEqual(['sam', 'kai']);
  });
});

describe('crewByNeed', () => {
  const crew = plan({
    planters: ['ready', 'noCache', 'none', 'noPiece', 'gone', 'ready2'].map((id) => ({ id, name: id })),
    assignments: [
      { planterId: 'ready', pieceId: 'west', cacheId: 'c-west' },
      { planterId: 'noCache', pieceId: 'west' },
      { planterId: 'noPiece', cacheId: 'c-east' },
      { planterId: 'gone', pieceId: 'deleted', cacheId: 'deleted' },
      { planterId: 'ready2', pieceId: 'east', cacheId: 'c-east' },
    ],
  });

  it('puts planters with nothing first, then no starting cache, then no piece, keeping roster order', () => {
    expect(crewByNeed(crew).needs.map((r) => r.planter.id)).toEqual(['none', 'gone', 'noCache', 'noPiece']);
    expect(crewByNeed(crew).placed.map((r) => r.planter.id)).toEqual(['ready', 'ready2']);
  });
  it('says in words what each one has and lacks', () => {
    const { needs, placed } = crewByNeed(crew);
    expect(needs.map((r) => r.where)).toEqual(['Not assigned', 'Not assigned', 'Piece 1 · no starting cache', 'Cache 2 · no piece']);
    expect(placed[0].where).toBe('Piece 1 · Cache 1');
  });
  it('leaves the plan untouched', () => {
    const before = JSON.stringify(crew);
    crewByNeed(crew);
    expect(JSON.stringify(crew)).toBe(before);
  });
});

describe('inheritedPiece', () => {
  it('takes the spec of the last piece that has one', () => {
    const pieces = [{ id: 'a', name: 'Piece 1', polygon: square(0), prescription: { spacingM: 2.7, species: ['Pl'] } }, { id: 'b', name: 'Piece 2', polygon: square(0) }];
    expect(inheritedPiece(pieces)).toEqual({ spacingM: 2.7, species: ['Pl'] });
  });
  it('is undefined when no piece has a spec yet', () => {
    expect(inheritedPiece(plan().pieces)).toBeUndefined();
  });
});
