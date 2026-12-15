import { byCentre, formatDistance, formatFar, lngLatToMerc, makeFrame, mercToLngLat, niceDistance, parentOf, skewOf, tileKey, tileRect, tilesInView, tileUrl, tileZoomFor, type TileSource } from './tiles';
import type { LngLat } from '../core/types';

const C = (lng: number, lat: number): LngLat => [lng, lat];

describe('mercator', () => {
  it('round-trips', () => {
    for (const p of [C(-117.5, 47.9), C(0, 0), C(150, -33), C(-125, 54)]) {
      const q = mercToLngLat(lngLatToMerc(p));
      expect(q[0]).toBeCloseTo(p[0], 8);
      expect(q[1]).toBeCloseTo(p[1], 8);
    }
  });
  it('puts the origin at zero and clamps the poles', () => {
    expect(lngLatToMerc(C(0, 0))[0]).toBeCloseTo(0);
    expect(Number.isFinite(lngLatToMerc(C(10, 90))[1])).toBe(true);
  });
});

describe('makeFrame', () => {
  const north = [C(-117.6, 47.95), C(-117.5, 47.95), C(-117.5, 47.9), C(-117.6, 47.9)] as [LngLat, LngLat, LngLat, LngLat];
  it('fits the width and keeps the shape', () => {
    const f = makeFrame(north, 400)!;
    expect(f.w).toBe(400);
    expect(f.h).toBeGreaterThan(0);
    expect(f.pic.rotation).toBeCloseTo(0, 6);
    expect(f.quad[0][0]).toBeCloseTo(0, 6);
    expect(f.quad[0][1]).toBeCloseTo(0, 6);
    expect(f.pic.w).toBeCloseTo(400, 3);
    expect(f.pic.h).toBeCloseTo(f.h, 3);
  });
  it('round-trips points', () => {
    const f = makeFrame(north, 400)!;
    const ll = C(-117.55, 47.92);
    const back = f.fromPx(f.toPx(ll));
    expect(back[0]).toBeCloseTo(ll[0], 8);
    expect(back[1]).toBeCloseTo(ll[1], 8);
  });
  it('north is up and east is right', () => {
    const f = makeFrame(north, 400)!;
    expect(f.toPx(C(-117.5, 47.9))[0]).toBeGreaterThan(f.toPx(C(-117.6, 47.9))[0]);
    expect(f.toPx(C(-117.5, 47.95))[1]).toBeLessThan(f.toPx(C(-117.5, 47.9))[1]);
  });
  it('rotates a picture whose top edge runs north-east, without skew', () => {
    // 30 degrees anticlockwise on the ground: top edge rises to the east.
    const a = (30 * Math.PI) / 180;
    const c = lngLatToMerc(C(-117.5, 47.9));
    const u: [number, number] = [Math.cos(a) * 1000, Math.sin(a) * 1000];
    const v: [number, number] = [Math.sin(a) * 1000, -Math.cos(a) * 1000];
    const tl = c, tr: [number, number] = [c[0] + u[0], c[1] + u[1]], bl: [number, number] = [c[0] + v[0], c[1] + v[1]];
    const br: [number, number] = [tr[0] + v[0], tr[1] + v[1]];
    const f = makeFrame([mercToLngLat(tl), mercToLngLat(tr), mercToLngLat(br), mercToLngLat(bl)], 300)!;
    // On screen y grows down, so a picture rising to the east is a negative rotation.
    expect(f.pic.rotation).toBeCloseTo(-a, 4);
    expect(skewOf(f.quad)).toBeLessThan(1e-6);
    expect(f.pic.w).toBeCloseTo(f.pic.h, 3);
    expect(f.w).toBe(300);
  });
  it('rejects an empty quad', () => {
    expect(makeFrame([C(1, 1), C(1, 1), C(1, 1), C(1, 1)], 300)).toBeNull();
  });
});

describe('tiles', () => {
  const frame = { ox: lngLatToMerc(C(-117.6, 47.95))[0], oy: lngLatToMerc(C(-117.6, 47.95))[1], mpu: 10 };
  it('finds the tile that holds a point, and that tile contains the point', () => {
    const z = 12;
    const f = makeFrame([C(-117.6, 47.95), C(-117.5, 47.95), C(-117.5, 47.9), C(-117.6, 47.9)], 400)!;
    const p = f.toPx(C(-117.55, 47.92));
    const tiles = tilesInView(f, z, { x0: p[0], y0: p[1], x1: p[0], y1: p[1] });
    expect(tiles).toHaveLength(1);
    const r = tileRect(f, tiles[0]);
    expect(p[0]).toBeGreaterThanOrEqual(r.x);
    expect(p[0]).toBeLessThan(r.x + r.size);
    expect(p[1]).toBeGreaterThanOrEqual(r.y);
    expect(p[1]).toBeLessThan(r.y + r.size);
    // Known slippy numbers for lon -117.55, lat 47.92 at z12.
    expect(tiles[0]).toEqual({ z: 12, x: 710, y: 1425 });
  });
  it('adds a margin and honours the cap', () => {
    const win = { x0: 0, y0: 0, x1: 100, y1: 100 };
    const a = tilesInView(frame, 14, win, 0);
    const b = tilesInView(frame, 14, win, 1);
    expect(b.length).toBeGreaterThan(a.length);
    expect(tilesInView(frame, 14, { x0: 0, y0: 0, x1: 1e6, y1: 1e6 }, 0, 20)).toHaveLength(20);
  });
  it('never asks for tiles outside the world', () => {
    const t = tilesInView({ ox: -20037508, oy: 20037508, mpu: 1000 }, 3, { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 });
    for (const x of t) {
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(x.y).toBeLessThan(8);
    }
  });
  it('picks a tile zoom that keeps tiles near 256 points and stays in range', () => {
    // mpu 10 m/pt at scale 1 -> 10 m per point; z14 tiles are ~2445 m = ~244 pt.
    expect(tileZoomFor(1, 10, 3, 20)).toBe(14);
    expect(tileZoomFor(2, 10, 3, 20)).toBe(15);
    expect(tileZoomFor(2, 10, 3, 14)).toBe(14);
    expect(tileZoomFor(1e-6, 10, 3, 20)).toBe(3);
  });
  it('orders tiles nearest the centre first', () => {
    const win = { x0: 0, y0: 0, x1: 2000, y1: 2000 };
    const tiles = tilesInView(frame, 14, win, 0);
    const sorted = byCentre(tiles, frame, 1000, 1000);
    const r0 = tileRect(frame, sorted[0]);
    const rl = tileRect(frame, sorted[sorted.length - 1]);
    const d = (r: { x: number; y: number; size: number }) => Math.hypot(r.x + r.size / 2 - 1000, r.y + r.size / 2 - 1000);
    expect(d(r0)).toBeLessThanOrEqual(d(rl));
  });
  it('finds the parent quadrant', () => {
    expect(parentOf({ z: 5, x: 11, y: 6 })).toEqual({ tile: { z: 4, x: 5, y: 3 }, qx: 1, qy: 0 });
  });
  it('builds urls and cache keys', () => {
    const s: TileSource = { id: 'u', url: 'https://x/{z}/{y}/{x}', minZoom: 0, maxZoom: 16, attribution: '' };
    expect(tileUrl(s, { z: 3, x: 1, y: 2 })).toBe('https://x/3/2/1');
    expect(tileKey(s, { z: 3, x: 1, y: 2 })).toBe('u/3/1/2');
  });
});

describe('scale bar and distances', () => {
  it('rounds down to 1, 2 or 5', () => {
    expect(niceDistance(730)).toBe(500);
    expect(niceDistance(1999)).toBe(1000);
    expect(niceDistance(2000)).toBe(2000);
    expect(niceDistance(0.9)).toBe(0.5);
    expect(niceDistance(0)).toBe(0);
    expect(niceDistance(NaN)).toBe(0);
  });
  it('formats', () => {
    expect(formatDistance(500)).toBe('500 m');
    expect(formatDistance(2000)).toBe('2 km');
    expect(formatDistance(1500)).toBe('1.5 km');
    expect(formatDistance(20000)).toBe('20 km');
  });
  it('separates thousands by hand', () => {
    expect(formatFar(3302700)).toBe('3,303 km');
    expect(formatFar(1234567000)).toBe('1,234,567 km');
    expect(formatFar(47500)).toBe('47.5 km');
    expect(formatFar(480)).toBe('480 m');
    expect(formatFar(250000)).toBe('250 km');
  });
});
