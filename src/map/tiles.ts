/**
 * Web Mercator maths for the picture map's basemap: where the map picture sits (rotated by its
 * georeference) in a north-up frame, which slippy tiles are on screen, and a scale bar. Pure.
 *
 * Frame: content points are Web Mercator metres divided by `mpu` (metres per content point), with
 * the origin at the top-left of the placed picture's bounding box. x grows east, y grows south.
 */
import type { LngLat } from '../core/types';

const R = 6378137;
const HALF = Math.PI * R;
const MAX_LAT = 85.0511287798;

export type Pt = [number, number];

export function lngLatToMerc([lng, lat]: LngLat): Pt {
  const la = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  return [(lng * Math.PI * R) / 180, R * Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360))];
}

export function mercToLngLat([x, y]: Pt): LngLat {
  return [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)];
}

export interface MapFrame {
  /** Content size in points; the placed picture's bounding box. */
  w: number;
  h: number;
  /** Mercator metres per content point. */
  mpu: number;
  /** Mercator position of the content's top-left. */
  ox: number;
  oy: number;
  /** The picture's corners (TL, TR, BR, BL) in content points. */
  quad: [Pt, Pt, Pt, Pt];
  /** Picture size in content points along its own axes, and its rotation (radians, clockwise on screen). */
  pic: { w: number; h: number; rotation: number };
  /** Ground metres per Mercator metre at the frame's centre latitude (1 / cosine of latitude, inverted). */
  groundPerMerc: number;
  toPx: (ll: LngLat) => Pt;
  fromPx: (p: Pt) => LngLat;
}

/** A frame around a quadrilateral given by its corners (top-left, top-right, bottom-right, bottom-left), `width` points wide. */
export function makeFrame(corners: [LngLat, LngLat, LngLat, LngLat], width: number): MapFrame | null {
  const m = corners.map(lngLatToMerc);
  if (!m.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return null;
  const xs = m.map((p) => p[0]), ys = m.map((p) => p[1]);
  const ox = Math.min(...xs), oy = Math.max(...ys);
  const bw = Math.max(...xs) - ox, bh = oy - Math.min(...ys);
  if (!(bw > 0) || !(bh > 0) || !(width > 0)) return null;
  const mpu = bw / width;
  const toPxM = (p: Pt): Pt => [(p[0] - ox) / mpu, (oy - p[1]) / mpu];
  const quad = m.map(toPxM) as [Pt, Pt, Pt, Pt];
  const [tl, tr, , bl] = quad;
  const lat = (corners[0][1] + corners[2][1]) / 2;
  return {
    w: width,
    h: bh / mpu,
    mpu,
    ox,
    oy,
    quad,
    pic: { w: Math.hypot(tr[0] - tl[0], tr[1] - tl[1]), h: Math.hypot(bl[0] - tl[0], bl[1] - tl[1]), rotation: Math.atan2(tr[1] - tl[1], tr[0] - tl[0]) },
    groundPerMerc: Math.cos((lat * Math.PI) / 180),
    toPx: (ll) => toPxM(lngLatToMerc(ll)),
    fromPx: ([x, y]) => mercToLngLat([ox + x * mpu, oy - y * mpu]),
  };
}

/**
 * How far the picture is from a rectangle's sides, as an angle: a rotated picture is placed with
 * rotation + scale only, so this reports how much a true quad would skew it (0 for a rectangle).
 */
export function skewOf(quad: [Pt, Pt, Pt, Pt]): number {
  const [tl, tr, , bl] = quad;
  const a = Math.atan2(tr[1] - tl[1], tr[0] - tl[0]);
  const b = Math.atan2(bl[1] - tl[1], bl[0] - tl[0]);
  return Math.abs(b - a - Math.PI / 2);
}

// ---- tiles ----

export interface TileRef {
  z: number;
  x: number;
  y: number;
}

/** Tile zoom whose tiles appear about `target` points wide at this camera scale. */
export function tileZoomFor(scale: number, mpu: number, minZ: number, maxZ: number, target = 256): number {
  'worklet';
  const metresPerPoint = mpu / Math.max(scale, 1e-9);
  const z = Math.log2((2 * HALF) / (target * metresPerPoint));
  return Math.max(minZ, Math.min(maxZ, Math.round(z)));
}

/** A tile's position and size in content points. */
export function tileRect(f: Pick<MapFrame, 'ox' | 'oy' | 'mpu'>, t: TileRef): { x: number; y: number; size: number } {
  const s = (2 * HALF) / Math.pow(2, t.z);
  return { x: (t.x * s - HALF - f.ox) / f.mpu, y: (f.oy - (HALF - t.y * s)) / f.mpu, size: s / f.mpu };
}

/** Tiles covering a view window (content points), with `margin` extra tiles each side; capped at `cap`. */
export function tilesInView(
  f: Pick<MapFrame, 'ox' | 'oy' | 'mpu'>,
  z: number,
  win: { x0: number; y0: number; x1: number; y1: number },
  margin = 0,
  cap = 60,
): TileRef[] {
  'worklet';
  const n = Math.pow(2, z);
  const s = (2 * HALF) / n;
  const col = (px: number) => Math.floor((f.ox + px * f.mpu + HALF) / s);
  const row = (py: number) => Math.floor((HALF - (f.oy - py * f.mpu)) / s);
  const c0 = Math.max(0, col(win.x0) - margin), c1 = Math.min(n - 1, col(win.x1) + margin);
  const r0 = Math.max(0, row(win.y0) - margin), r1 = Math.min(n - 1, row(win.y1) + margin);
  const out: TileRef[] = [];
  for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) {
    out.push({ z, x, y });
    if (out.length >= cap) return out;
  }
  return out;
}

/** A string that changes exactly when the set of tiles under a window changes (for change detection on the UI thread). */
export function viewKey(ox: number, oy: number, mpu: number, z: number, win: { x0: number; y0: number; x1: number; y1: number }): string {
  'worklet';
  const n = Math.pow(2, z);
  const s = (2 * HALF) / n;
  const c0 = Math.floor((ox + win.x0 * mpu + HALF) / s), c1 = Math.floor((ox + win.x1 * mpu + HALF) / s);
  const r0 = Math.floor((HALF - (oy - win.y0 * mpu)) / s), r1 = Math.floor((HALF - (oy - win.y1 * mpu)) / s);
  return `${z}:${c0}:${r0}:${c1}:${r1}`;
}

/** Order tiles nearest the window's centre first, so a cap or a download queue favours what is in the middle. */
export function byCentre(tiles: TileRef[], f: Pick<MapFrame, 'ox' | 'oy' | 'mpu'>, cx: number, cy: number): TileRef[] {
  const d = (t: TileRef) => {
    const r = tileRect(f, t);
    return Math.hypot(r.x + r.size / 2 - cx, r.y + r.size / 2 - cy);
  };
  return [...tiles].sort((a, b) => d(a) - d(b));
}

/** The tile one zoom out that contains this one, and where this one sits in it (0 or 1 per axis). */
export function parentOf(t: TileRef): { tile: TileRef; qx: number; qy: number } {
  return { tile: { z: t.z - 1, x: t.x >> 1, y: t.y >> 1 }, qx: t.x & 1, qy: t.y & 1 };
}

// ---- scale bar ----

/** The longest round distance (1, 2, 5 x 10^n metres) not above `maxM`. */
export function niceDistance(maxM: number): number {
  if (!(maxM > 0) || !Number.isFinite(maxM)) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(maxM)));
  for (const k of [5, 2, 1]) if (k * p <= maxM) return k * p;
  return p;
}

export function formatDistance(m: number): string {
  if (m >= 1000) {
    const km = m / 1000;
    return `${km >= 10 ? Math.round(km) : Math.round(km * 10) / 10} km`;
  }
  return `${Math.round(m)} m`;
}

/** "3,303 km": thousands separated by hand (Hermes' toLocaleString is not reliable), whole km from 100 km. */
export function formatFar(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  if (km < 100) return `${Math.round(km * 10) / 10} km`;
  return `${String(Math.round(km)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} km`;
}

// ---- tile source ----

export interface TileSource {
  id: string;
  /** `{z}`, `{x}`, `{y}` placeholders. */
  url: string;
  minZoom: number;
  /** Deepest level the server has; closer views stretch this level. */
  maxZoom: number;
  attribution: string;
}

export function tileUrl(src: TileSource, t: TileRef): string {
  return src.url.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y));
}

export function tileKey(src: TileSource, t: TileRef): string {
  return `${src.id}/${t.z}/${t.x}/${t.y}`;
}
