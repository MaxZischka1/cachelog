/**
 * GeoJSON builders turning PlanContent into map sources. Pure (no RN imports).
 * Style values are baked into feature properties and read with ["get", ...] in layer paint.
 */
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { ID, LngLat, PieceStatus, PlanContent } from '../core/types';
import { closeRing, isValidLngLat, ringCentroid } from './geo';
import {
  CACHE_RADIUS,
  CACHE_RADIUS_HIGHLIGHT,
  HAZARD_RADIUS,
  HAZARD_RADIUS_HIGHLIGHT,
  pieceStyle,
} from './style';

export type FC = FeatureCollection<Geometry, Record<string, any>>;
export type SelectableKind = 'sketch' | 'cache' | 'piece' | 'hazard' | 'pin';
export type Selection = { [K in SelectableKind]: { type: K; id: ID } }[SelectableKind];

export const emptyFC = (): FC => ({ type: 'FeatureCollection', features: [] });

function feature(geometry: Geometry, properties: Record<string, any>): Feature<Geometry, Record<string, any>> {
  return { type: 'Feature', geometry, properties };
}

function validRing(ring: LngLat[] | undefined): LngLat[] | null {
  const pts = (ring ?? []).filter(isValidLngLat);
  return pts.length >= 3 ? pts : null;
}

export interface PlanFeatures {
  pieces: FC;
  pieceLabels: FC;
  caches: FC;
  hazardPoints: FC;
  hazardAreas: FC;
  sketchLines: FC;
  sketchLabels: FC;
}

export interface PlanFeatureOptions {
  statuses?: Record<ID, PieceStatus>;
  highlightIds?: ID[];
  cacheLabels?: Record<ID, string>;
}

export function cacheLabelText(name: string, extra: string | undefined): string {
  return extra && extra.trim() ? `${name}\n${extra}` : name;
}

export function pieceLabelText(name: string, planters: number): string {
  return planters > 0 ? `${name}\n${planters} planter${planters === 1 ? '' : 's'}` : name;
}

export function buildPlanFeatures(plan: PlanContent | null, opts: PlanFeatureOptions = {}): PlanFeatures {
  const out: PlanFeatures = {
    pieces: emptyFC(),
    pieceLabels: emptyFC(),
    caches: emptyFC(),
    hazardPoints: emptyFC(),
    hazardAreas: emptyFC(),
    sketchLines: emptyFC(),
    sketchLabels: emptyFC(),
  };
  if (!plan) return out;
  const hl = new Set(opts.highlightIds ?? []);

  // Head count on each piece, so the map shows who is where without opening anything.
  const pieceCrew = new Map<ID, number>();
  for (const { pieceId } of plan.assignments ?? []) if (pieceId) pieceCrew.set(pieceId, (pieceCrew.get(pieceId) ?? 0) + 1);

  (plan.pieces ?? []).forEach((p, index) => {
    const ring = validRing(p.polygon);
    if (!ring) return;
    const highlight = hl.has(p.id);
    const status: PieceStatus = opts.statuses?.[p.id] ?? 'not-started';
    const st = pieceStyle(status, highlight, index);
    out.pieces.features.push(
      feature({ type: 'Polygon', coordinates: [closeRing(ring)] }, { kind: 'piece', id: p.id, name: p.name, status, highlight, ...st }),
    );
    const c = ringCentroid(ring);
    if (c) out.pieceLabels.features.push(feature({ type: 'Point', coordinates: c }, { kind: 'piece', id: p.id, label: pieceLabelText(p.name, pieceCrew.get(p.id) ?? 0), highlight }));
  });

  for (const mark of plan.sketch ?? []) {
    const path = mark.path.filter(isValidLngLat);
    if (path.length < (mark.kind === 'label' ? 1 : 2)) continue;
    const highlight = hl.has(mark.id);
    const color = mark.kind === 'treeline' ? '#176B3A' : mark.kind === 'arrow' ? '#9B360F' : '#613CB0';
    const props = { kind: 'sketch', id: mark.id, label: mark.label, color, highlight, standalone: mark.kind === 'label', lineWidth: highlight ? 6 : 4 };
    if (mark.kind !== 'label') out.sketchLines.features.push(feature({ type: 'LineString', coordinates: path }, props));
    const head = mark.kind === 'arrow' ? arrowhead(path) : null;
    if (head) out.sketchLines.features.push(feature({ type: 'LineString', coordinates: head }, props));
    out.sketchLabels.features.push(feature({ type: 'Point', coordinates: path[Math.floor((path.length - 1) / 2)] }, props));
  }

  const planterNames = new Map(plan.planters.map((planter) => [planter.id, planter.name]));
  const cacheCrew = new Map<ID, string[]>();
  for (const { planterId, cacheId } of plan.assignments) {
    const name = planterNames.get(planterId);
    const already = cacheCrew.get(cacheId ?? '') ?? [];
    if (cacheId && name && !already.includes(name)) cacheCrew.set(cacheId, [...already, name]);
  }
  for (const c of plan.caches ?? []) {
    if (!isValidLngLat(c.position)) continue;
    const crew = cacheCrew.get(c.id) ?? [];
    // A full crew's names bury the map; past two they become a count.
    const crewLabel = crew.length > 2 ? `${crew.length} planters` : crew.join(', ');
    const highlight = hl.has(c.id);
    out.caches.features.push(
      feature(
        { type: 'Point', coordinates: c.position },
        {
          kind: 'cache',
          id: c.id,
          name: c.name,
          label: cacheLabelText(c.name, [opts.cacheLabels?.[c.id], crewLabel].filter(Boolean).join(' · ')),
          highlight,
          radius: highlight ? CACHE_RADIUS_HIGHLIGHT : CACHE_RADIUS,
        },
      ),
    );
  }

  for (const h of plan.hazards ?? []) {
    const highlight = hl.has(h.id);
    const base = { kind: 'hazard', id: h.id, label: h.note ?? '', highlight };
    if (h.kind === 'area') {
      const ring = validRing(h.geometry);
      if (!ring) continue;
      out.hazardAreas.features.push(
        feature({ type: 'Polygon', coordinates: [closeRing(ring)] }, { ...base, lineWidth: highlight ? 5 : 2.5 }),
      );
    } else {
      const p = h.geometry?.[0];
      if (!isValidLngLat(p)) continue;
      out.hazardPoints.features.push(
        feature({ type: 'Point', coordinates: p }, { ...base, radius: highlight ? HAZARD_RADIUS_HIGHLIGHT : HAZARD_RADIUS }),
      );
    }
  }
  return out;
}

/** Geographic arrow wings, scaled to the drawn line and corrected for latitude. */
function arrowhead(path: LngLat[]): LngLat[] | null {
  const end = path[path.length - 1];
  const previous = path.slice(0, -1).reverse().find((point) => point[0] !== end[0] || point[1] !== end[1]);
  if (!previous) return null;
  const longitudeScale = Math.max(0.01, Math.cos(end[1] * Math.PI / 180));
  const dx = (end[0] - previous[0]) * longitudeScale;
  const dy = end[1] - previous[1];
  const length = Math.hypot((end[0] - path[0][0]) * longitudeScale, end[1] - path[0][1]);
  const size = Math.max(length, Math.hypot(dx, dy)) * 0.2;
  const angle = Math.atan2(dy, dx);
  const wing = (offset: number): LngLat => [
    end[0] - Math.cos(angle + offset) * size / longitudeScale,
    end[1] - Math.sin(angle + offset) * size,
  ];
  const head = [wing(0.52), end, wing(-0.52)];
  return head.every(isValidLngLat) ? head : null;
}

/** Previous plan version for review: polygons (pieces + hazard areas) and points (caches + hazard points). Not selectable. */
export function buildGhostFeatures(plan: PlanContent | null | undefined): { polygons: FC; points: FC } {
  const polygons = emptyFC();
  const points = emptyFC();
  if (!plan) return { polygons, points };
  for (const p of plan.pieces ?? []) {
    const ring = validRing(p.polygon);
    if (ring) polygons.features.push(feature({ type: 'Polygon', coordinates: [closeRing(ring)] }, { kind: 'ghost', id: p.id }));
  }
  for (const h of plan.hazards ?? []) {
    if (h.kind === 'area') {
      const ring = validRing(h.geometry);
      if (ring) polygons.features.push(feature({ type: 'Polygon', coordinates: [closeRing(ring)] }, { kind: 'ghost', id: h.id }));
    } else if (isValidLngLat(h.geometry?.[0])) {
      points.features.push(feature({ type: 'Point', coordinates: h.geometry[0] }, { kind: 'ghost', id: h.id }));
    }
  }
  for (const c of plan.caches ?? []) {
    if (isValidLngLat(c.position)) points.features.push(feature({ type: 'Point', coordinates: c.position }, { kind: 'ghost', id: c.id }));
  }
  return { polygons, points };
}

/** In-progress polygon while drawing: shape (line for 2 pts, polygon for >=3) and vertex dots. */
export function buildDraftFeatures(points: LngLat[]): { shape: FC; vertices: FC } {
  const shape = emptyFC();
  const vertices = emptyFC();
  points.forEach((p, i) => vertices.features.push(feature({ type: 'Point', coordinates: p }, { index: i, first: i === 0 })));
  if (points.length === 2) shape.features.push(feature({ type: 'LineString', coordinates: points }, {}));
  if (points.length >= 3) shape.features.push(feature({ type: 'Polygon', coordinates: [closeRing(points)] }, {}));
  return { shape, vertices };
}

/** A shape being reshaped: its outline, its corners (the picked one marked) and a "+" on each edge. */
export function buildEditFeatures(ring: LngLat[], sel: number | null): { shape: FC; corners: FC; mids: FC } {
  const { shape } = buildDraftFeatures(ring);
  const corners = emptyFC();
  const mids = emptyFC();
  ring.forEach((p, i) => corners.features.push(feature({ type: 'Point', coordinates: p }, { index: i, picked: i === sel })));
  if (ring.length >= 2) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      mids.features.push(feature({ type: 'Point', coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }, { after: i }));
    });
  }
  return { shape, corners, mids };
}

const KIND_PRIORITY: Record<SelectableKind, number> = { pin: 0, cache: 1, hazard: 2, sketch: 3, piece: 4 };

/**
 * Picks the best selection from features under a tap: caches beat hazards beat pieces
 * (small targets win over the big polygon they sit in).
 */
export function selectionFromFeatures(features: { properties?: Record<string, any> | null }[]): Selection | null {
  let best: Selection | null = null;
  for (const f of features) {
    const kind = f.properties?.kind;
    const id = f.properties?.id;
    if ((kind === 'cache' || kind === 'hazard' || kind === 'piece' || kind === 'pin' || kind === 'sketch') && typeof id === 'string') {
      if (!best || KIND_PRIORITY[kind as SelectableKind] < KIND_PRIORITY[best.type]) best = { type: kind, id };
    }
  }
  return best;
}

/** A crew pin to draw: who/what in the label, colour by kind. */
export interface MapPin {
  id: ID;
  position: LngLat;
  label: string;
  /** hazard pins are red, requests (cache low / need trees / question) amber, the rest blue-grey. */
  tone: 'danger' | 'request' | 'info';
  resolved?: boolean;
}

export function buildPinFeatures(pins: MapPin[] | undefined, highlightIds: ID[] = []): FC {
  const fc = emptyFC();
  const hl = new Set(highlightIds);
  for (const p of pins ?? []) {
    if (!isValidLngLat(p.position)) continue;
    fc.features.push(
      feature(
        { type: 'Point', coordinates: p.position },
        { kind: 'pin', id: p.id, label: p.label, tone: p.tone, resolved: !!p.resolved, highlight: hl.has(p.id), radius: hl.has(p.id) ? 15 : 10 },
      ),
    );
  }
  return fc;
}
