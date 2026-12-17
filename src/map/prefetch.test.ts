import type { Block } from '../core/types';
import { PREFETCH_CONCURRENCY, prefetchBasemap, tilesForBounds } from './prefetch';
import type { TileSource } from './tiles';

const src: TileSource = { id: 't', url: 'https://example.invalid/{z}/{x}/{y}', minZoom: 2, maxZoom: 16, attribution: '' };

const block = (ring: [number, number][]): Block => ({
  id: 'b',
  name: 'B',
  pricesCents: {},
  emergency: {},
  createdAt: '2026-12-17T00:00:00Z',
  layers: [{ id: 'v', kind: 'vector', name: 'Outline', geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }] } }],
});

describe('tilesForBounds', () => {
  it('covers the box at each zoom, coarse levels first', () => {
    const tiles = tilesForBounds([[-115.01, 53.0], [-114.99, 53.01]], 10, 12);
    expect(tiles[0].z).toBe(10);
    expect(tiles[tiles.length - 1].z).toBe(12);
    // At zoom 10 a 1.3 km box sits in one or two tiles.
    expect(tiles.filter((t) => t.z === 10).length).toBeLessThanOrEqual(2);
    // Known tile for this spot at zoom 12 (x from longitude, y from latitude).
    expect(tiles).toContainEqual({ z: 12, x: 739, y: 1334 });
  });
});

describe('prefetchBasemap', () => {
  const ring: [number, number][] = [[-115.01, 53.0], [-114.99, 53.0], [-114.99, 53.01], [-115.01, 53.0]];

  it('fetches every tile and counts the ones the server lacks', async () => {
    const seen: number[] = [];
    const progress: number[] = [];
    const out = await prefetchBasemap(block(ring), null, (p) => progress.push(p), src, async (_s, t) => {
      seen.push(t.z);
      return t.z <= 12 ? 'file:///tile' : null;
    });
    expect(Math.min(...seen)).toBe(10);
    expect(Math.max(...seen)).toBe(16);
    expect(out.saved).toBeGreaterThan(0);
    expect(out.skipped).toBeGreaterThan(0);
    expect(progress[progress.length - 1]).toBe(100);
  });

  it('says so when nothing could be saved', async () => {
    await expect(prefetchBasemap(block(ring), null, undefined, src, async () => null)).rejects.toThrow('Check your connection');
  });

  it('refuses an area far bigger than a block', async () => {
    const huge: [number, number][] = [[-120, 50], [-110, 50], [-110, 55], [-120, 50]];
    await expect(prefetchBasemap(block(huge), null, undefined, src, async () => 'x')).rejects.toThrow('too large');
  });

  it('needs something on the block to know where to look', async () => {
    const empty: Block = { ...block(ring), layers: [] };
    await expect(prefetchBasemap(empty, null, undefined, src, async () => 'x')).rejects.toThrow('Nothing to download');
  });
});

describe('prefetchBasemap pacing', () => {
  const ring: [number, number][] = [[-115.01, 53.0], [-114.99, 53.0], [-114.99, 53.01], [-115.01, 53.0]];
  it('keeps only a few downloads in flight and survives a failing tile', async () => {
    let active = 0;
    let peak = 0;
    let calls = 0;
    const out = await prefetchBasemap(block(ring), null, undefined, src, async () => {
      const n = ++calls;
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 1));
      active -= 1;
      if (n === 3) throw new Error('network');
      return 'file:///tile';
    });
    expect(peak).toBeLessThanOrEqual(PREFETCH_CONCURRENCY);
    expect(peak).toBeGreaterThan(1);
    expect(out.skipped).toBe(1);
    expect(out.saved).toBe(calls - 1);
  });
});
