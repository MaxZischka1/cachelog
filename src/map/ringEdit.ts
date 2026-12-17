import type { LngLat } from '../core/types';

/**
 * Corner editing for a drawn piece or hazard area, shared by both map renderers.
 *
 * Works the way field map editors (Fulcrum, Mergin Maps, ArcGIS Field Maps) do on a phone:
 * tap a corner to pick it up, tap the map where it should go, tap a "+" between two corners to
 * add one there, and delete the picked corner. Every change can be undone and redone.
 * Tap to move, not drag, because a drag fights the gesture that pans the map, and a tap
 * lands exactly where the finger was.
 */

export type Pt = [number, number];

export interface RingEditState {
  ring: LngLat[];
  /** Index of the picked-up corner, if any. */
  sel: number | null;
  past: { ring: LngLat[]; sel: number | null }[];
  future: { ring: LngLat[]; sel: number | null }[];
}

export type RingEditAction =
  | { type: 'init'; ring: LngLat[] }
  | { type: 'pick'; index: number }
  | { type: 'insert'; after: number }
  | { type: 'move'; to: LngLat }
  | { type: 'delete' }
  | { type: 'deselect' }
  | { type: 'undo' }
  | { type: 'redo' };

export const MIN_CORNERS = 3;
const HISTORY_LIMIT = 100;

export function initRingEdit(ring: LngLat[]): RingEditState {
  return { ring: openRing(ring), sel: null, past: [], future: [] };
}

/** Drop a repeated closing point so each corner appears once. */
export function openRing(ring: LngLat[]): LngLat[] {
  if (ring.length > 1) {
    const a = ring[0];
    const b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) return ring.slice(0, -1).map((p) => [p[0], p[1]] as LngLat);
  }
  return ring.map((p) => [p[0], p[1]] as LngLat);
}

/** Midpoint of each edge; entry i sits between corner i and corner i + 1 (wrapping). */
export function edgeMidpoints(ring: LngLat[]): LngLat[] {
  if (ring.length < 2) return [];
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as LngLat;
  });
}

function commit(s: RingEditState, ring: LngLat[], sel: number | null): RingEditState {
  const past = [...s.past, { ring: s.ring, sel: s.sel }];
  return { ring, sel, past: past.length > HISTORY_LIMIT ? past.slice(-HISTORY_LIMIT) : past, future: [] };
}

export function ringEditReducer(s: RingEditState, a: RingEditAction): RingEditState {
  switch (a.type) {
    case 'init':
      return initRingEdit(a.ring);
    case 'pick':
      if (a.index < 0 || a.index >= s.ring.length) return s;
      // Tapping the picked corner again puts it down.
      return { ...s, sel: s.sel === a.index ? null : a.index };
    case 'deselect':
      return s.sel === null ? s : { ...s, sel: null };
    case 'insert': {
      if (s.ring.length < 2 || a.after < 0 || a.after >= s.ring.length) return s;
      const mid = edgeMidpoints(s.ring)[a.after];
      const ring = [...s.ring.slice(0, a.after + 1), mid, ...s.ring.slice(a.after + 1)];
      return commit(s, ring, a.after + 1);
    }
    case 'move': {
      if (s.sel === null) return s;
      const ring = s.ring.map((p, i) => (i === s.sel ? ([a.to[0], a.to[1]] as LngLat) : p));
      return commit(s, ring, s.sel);
    }
    case 'delete': {
      if (s.sel === null || s.ring.length <= MIN_CORNERS) return s;
      const ring = s.ring.filter((_, i) => i !== s.sel);
      return commit(s, ring, null);
    }
    case 'undo': {
      const prev = s.past[s.past.length - 1];
      if (!prev) return s;
      return { ring: prev.ring, sel: prev.sel, past: s.past.slice(0, -1), future: [{ ring: s.ring, sel: s.sel }, ...s.future] };
    }
    case 'redo': {
      const next = s.future[0];
      if (!next) return s;
      return { ring: next.ring, sel: next.sel, past: [...s.past, { ring: s.ring, sel: s.sel }], future: s.future.slice(1) };
    }
  }
}

export type Handle = { kind: 'corner'; index: number } | { kind: 'midpoint'; after: number };

/**
 * What a tap at `tap` (screen points) lands on. Corners win over "+" handles, and the closest
 * within `reach` wins. `corners` and `mids` are the same handles already turned into screen points.
 */
export function pickHandle(tap: Pt, corners: Pt[], mids: Pt[], reach: number): Handle | null {
  let best: { d: number; h: Handle } | null = null;
  corners.forEach(([x, y], index) => {
    const d = Math.hypot(x - tap[0], y - tap[1]);
    if (d <= reach && (!best || d < best.d)) best = { d, h: { kind: 'corner', index } };
  });
  if (best) return (best as { h: Handle }).h;
  mids.forEach(([x, y], after) => {
    // A "+" is smaller, and must not steal a tap meant for the map beside a short edge.
    const d = Math.hypot(x - tap[0], y - tap[1]);
    if (d <= reach * 0.8 && (!best || d < best.d)) best = { d, h: { kind: 'midpoint', after } };
  });
  return best ? (best as { h: Handle }).h : null;
}

/** The action a tap should make, given what it landed on. */
export function tapAction(s: RingEditState, hit: Handle | null, at: LngLat): RingEditAction | null {
  if (hit?.kind === 'corner') return { type: 'pick', index: hit.index };
  if (hit?.kind === 'midpoint') return { type: 'insert', after: hit.after };
  if (s.sel !== null) return { type: 'move', to: at };
  return null;
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function segmentsCross(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when two edges that don't share a corner cross, which makes a bow-tie the app can't measure. */
export function ringCrossesItself(ring: LngLat[]): boolean {
  const r = openRing(ring) as Pt[];
  const n = r.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue; // neighbours share a corner
      if (segmentsCross(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Area as the crew reads it: "2.4 ha", or "0.35 ha" under one hectare. */
export function formatHa(ha: number): string {
  if (!Number.isFinite(ha) || ha <= 0) return '0 ha';
  return ha < 1 ? `${ha.toFixed(2)} ha` : ha < 100 ? `${ha.toFixed(1)} ha` : `${Math.round(ha)} ha`;
}
