import type { LngLat } from '../core/types';
import { edgeMidpoints, formatHa, initRingEdit, openRing, pickHandle, ringCrossesItself, ringEditReducer, tapAction, type RingEditAction, type RingEditState } from './ringEdit';

const square: LngLat[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const run = (s: RingEditState, ...actions: RingEditAction[]) => actions.reduce(ringEditReducer, s);

describe('corner editing', () => {
  it('drops a repeated closing point', () => {
    expect(openRing([...square, [0, 0]])).toEqual(square);
    expect(initRingEdit([...square, [0, 0]]).ring).toHaveLength(4);
  });

  it('picks a corner, moves it where the next tap lands, and keeps it picked', () => {
    const s = run(initRingEdit(square), { type: 'pick', index: 2 }, { type: 'move', to: [2, 2] });
    expect(s.ring[2]).toEqual([2, 2]);
    expect(s.sel).toBe(2);
    expect(s.past).toHaveLength(1); // picking alone is not a change
  });

  it('tapping the picked corner again puts it down', () => {
    const s = run(initRingEdit(square), { type: 'pick', index: 1 }, { type: 'pick', index: 1 });
    expect(s.sel).toBeNull();
  });

  it('adds a corner at the middle of an edge, including the closing edge', () => {
    const s = run(initRingEdit(square), { type: 'insert', after: 0 });
    expect(s.ring).toEqual([[0, 0], [0.5, 0], [1, 0], [1, 1], [0, 1]]);
    expect(s.sel).toBe(1);
    const closing = run(initRingEdit(square), { type: 'insert', after: 3 });
    expect(closing.ring[4]).toEqual([0, 0.5]);
  });

  it('deletes the picked corner but never below three', () => {
    const s = run(initRingEdit(square), { type: 'pick', index: 0 }, { type: 'delete' });
    expect(s.ring).toEqual([[1, 0], [1, 1], [0, 1]]);
    const t = run(s, { type: 'pick', index: 0 }, { type: 'delete' });
    expect(t.ring).toHaveLength(3);
  });

  it('undoes and redoes every change', () => {
    let s = run(initRingEdit(square), { type: 'pick', index: 2 }, { type: 'move', to: [3, 3] }, { type: 'insert', after: 0 });
    expect(s.ring).toHaveLength(5);
    s = run(s, { type: 'undo' });
    expect(s.ring).toEqual([[0, 0], [1, 0], [3, 3], [0, 1]]);
    s = run(s, { type: 'undo' });
    expect(s.ring).toEqual(square);
    expect(run(s, { type: 'undo' })).toBe(s);
    s = run(s, { type: 'redo' }, { type: 'redo' });
    expect(s.ring).toHaveLength(5);
    // A new change clears redo.
    s = run(s, { type: 'undo' }, { type: 'pick', index: 0 }, { type: 'move', to: [-1, -1] });
    expect(s.future).toHaveLength(0);
  });

  it('gives each edge one "+" between its corners', () => {
    expect(edgeMidpoints(square)).toEqual([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]);
  });

  it('prefers a corner over a nearby "+", and ignores taps out of reach', () => {
    const corners: [number, number][] = [[0, 0], [100, 0]];
    const mids: [number, number][] = [[50, 0]];
    expect(pickHandle([4, 3], corners, mids, 22)).toEqual({ kind: 'corner', index: 0 });
    expect(pickHandle([52, 2], corners, mids, 22)).toEqual({ kind: 'midpoint', after: 0 });
    expect(pickHandle([50, 40], corners, mids, 22)).toBeNull();
  });

  it('turns a tap into the right action', () => {
    const idle = initRingEdit(square);
    expect(tapAction(idle, null, [5, 5])).toBeNull();
    expect(tapAction(idle, { kind: 'corner', index: 1 }, [5, 5])).toEqual({ type: 'pick', index: 1 });
    expect(tapAction(idle, { kind: 'midpoint', after: 2 }, [5, 5])).toEqual({ type: 'insert', after: 2 });
    const picked = run(idle, { type: 'pick', index: 1 });
    expect(tapAction(picked, null, [5, 5])).toEqual({ type: 'move', to: [5, 5] });
  });

  it('spots a bow-tie', () => {
    expect(ringCrossesItself(square)).toBe(false);
    expect(ringCrossesItself([[0, 0], [1, 1], [1, 0], [0, 1]])).toBe(true);
    expect(ringCrossesItself([[0, 0], [1, 0], [1, 1]])).toBe(false);
  });

  it('formats area for the crew', () => {
    expect(formatHa(0.348)).toBe('0.35 ha');
    expect(formatHa(12.34)).toBe('12.3 ha');
    expect(formatHa(240.6)).toBe('241 ha');
    expect(formatHa(0)).toBe('0 ha');
  });
});

describe('editor hints', () => {
  // Imported here so the hook file's React import stays out of the pure tests above.
  const { editHint, drawHint } = jest.requireActual('./useRingEdit') as typeof import('./useRingEdit');
  const field: LngLat[] = [[-115.7, 54.1], [-115.69, 54.1], [-115.69, 54.105], [-115.7, 54.105]];

  it('shows the area while drawing once there is a shape', () => {
    expect(drawHint(field.slice(0, 2))).toBe('Tap to add corners (2/3 minimum)');
    expect(drawHint(field)).toMatch(/^4 corners, \d+(\.\d+)? ha\. Tap Done when finished$/);
    expect(drawHint([[0, 0], [1, 1], [1, 0], [0, 1]])).toMatch(/edges cross/);
  });

  it('says what a tap will do while reshaping', () => {
    expect(editHint(field, null, false)).toMatch(/^Tap a corner to move it, or \+ to add one\. /);
    expect(editHint(field, 1, false)).toMatch(/^Tap where corner 2 goes, or delete it\. /);
    expect(editHint(field, null, true)).toMatch(/edges cross/);
  });
});
