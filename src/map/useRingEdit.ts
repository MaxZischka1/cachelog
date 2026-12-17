import { useEffect, useReducer } from 'react';
import { polygonAreaHa } from '../core/plan/geo';
import type { LngLat } from '../core/types';
import type { MapMode } from './BlockMap';
import { formatHa, initRingEdit, MIN_CORNERS, ringCrossesItself, ringEditReducer } from './ringEdit';

/** Corner-editing state for a map in 'edit-polygon' mode. Both map renderers use it. */
export function useRingEdit(mode: MapMode) {
  const start = mode.kind === 'edit-polygon' ? mode.ring : null;
  const [state, dispatch] = useReducer(ringEditReducer, start ?? [], initRingEdit);
  // Start afresh each time a shape is opened for editing.
  useEffect(() => {
    if (start) dispatch({ type: 'init', ring: start });
  }, [start]);
  const crosses = ringCrossesItself(state.ring);
  return {
    state,
    dispatch,
    crosses,
    canDone: state.ring.length >= MIN_CORNERS && !crosses,
    canDelete: state.sel !== null && state.ring.length > MIN_CORNERS,
    hint: editHint(state.ring, state.sel, crosses),
  };
}

export function editHint(ring: LngLat[], sel: number | null, crosses: boolean): string {
  if (crosses) return 'Two edges cross. Move a corner so they don’t.';
  const area = formatHa(polygonAreaHa(ring));
  if (sel !== null) return `Tap where corner ${sel + 1} goes, or delete it. ${area}`;
  return `Tap a corner to move it, or + to add one. ${area}`;
}

/** Banner while tapping corners of a new shape: count first, area once it is a shape. */
export function drawHint(draft: LngLat[]): string {
  if (draft.length < 3) return `Tap to add corners (${draft.length}/3 minimum)`;
  const crosses = ringCrossesItself(draft);
  return crosses
    ? `${draft.length} corners. Two edges cross; Undo the last corner.`
    : `${draft.length} corners, ${formatHa(polygonAreaHa(draft))}. Tap Done when finished`;
}
