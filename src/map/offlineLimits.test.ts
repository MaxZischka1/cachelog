import type { Bounds } from './geo';
import {
  crewOpsUserAgent,
  loweredZoomNote,
  OPENFREEMAP_MAX_BYTES,
  OPENFREEMAP_MAX_TILES,
  OPENFREEMAP_URL_MATCH,
  overSizeLimit,
  planOfflineZoom,
} from './offlineLimits';
import { countTilesForBounds, tilesForBounds } from './prefetch';

/** A box about `km` kilometres square around a point in the BC interior (lat 50). */
function box(km: number, lng = -120, lat = 50): Bounds {
  const dLat = km / 2 / 111.32;
  const dLng = km / 2 / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat + dLat],
  ];
}

describe('countTilesForBounds', () => {
  it('counts the whole world per level', () => {
    const world: Bounds = [
      [-180, -85],
      [179.999, 85],
    ];
    expect(countTilesForBounds(world, 0, 2)).toBe(1 + 4 + 16);
  });

  it('matches the tile list for block-sized boxes', () => {
    for (const km of [0.5, 3, 7, 15]) {
      const b = box(km);
      expect(countTilesForBounds(b, 10, 16)).toBe(tilesForBounds(b, 10, 16).length);
    }
  });

  it('is zero for an empty zoom range', () => {
    expect(countTilesForBounds(box(3), 12, 11)).toBe(0);
  });
});

describe('planOfflineZoom', () => {
  it('keeps zoom 16 for an ordinary block', () => {
    const p = planOfflineZoom(box(5), 10, 16);
    expect(p).toEqual({ ok: true, maxZoom: 16, tiles: countTilesForBounds(box(5), 10, 16), lowered: false });
    if (p.ok) expect(p.tiles).toBeLessThanOrEqual(OPENFREEMAP_MAX_TILES);
  });

  it('lowers the top zoom to the highest level that fits', () => {
    const b = box(25);
    expect(countTilesForBounds(b, 10, 16)).toBeGreaterThan(OPENFREEMAP_MAX_TILES);
    const p = planOfflineZoom(b, 10, 16);
    if (!p.ok) throw new Error('expected a plan');
    expect(p.lowered).toBe(true);
    expect(p.maxZoom).toBeLessThan(16);
    expect(p.maxZoom).toBeGreaterThanOrEqual(13);
    expect(p.tiles).toBeLessThanOrEqual(OPENFREEMAP_MAX_TILES);
    expect(countTilesForBounds(b, 10, p.maxZoom + 1)).toBeGreaterThan(OPENFREEMAP_MAX_TILES);
  });

  it('refuses an area that only fits below the lowest useful zoom', () => {
    const b = box(150);
    const p = planOfflineZoom(b, 10, 16);
    expect(p.ok).toBe(false);
    if (p.ok) return;
    expect(p.tiles).toBe(countTilesForBounds(b, 10, 13));
    expect(p.tiles).toBeGreaterThan(OPENFREEMAP_MAX_TILES);
    expect(p.message).toMatch(/too large to save offline/);
    expect(p.message).toContain('3,000');
  });

  it('honours a custom limit and floor', () => {
    const b = box(5);
    const p = planOfflineZoom(b, 10, 16, 50, 11);
    if (!p.ok) throw new Error('expected a plan');
    expect(p.tiles).toBeLessThanOrEqual(50);
    expect(p.maxZoom).toBeGreaterThanOrEqual(11);
  });

  it('never goes below the bottom zoom when the floor is under it', () => {
    const p = planOfflineZoom(box(3), 14, 16, 1, 10);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.tiles).toBe(countTilesForBounds(box(3), 14, 14));
  });
});

describe('overSizeLimit', () => {
  it('trips only past 50 MB', () => {
    expect(overSizeLimit(OPENFREEMAP_MAX_BYTES)).toBe(false);
    expect(overSizeLimit(OPENFREEMAP_MAX_BYTES + 1)).toBe(true);
    expect(overSizeLimit(1_000)).toBe(false);
  });

  it('ignores missing or bad numbers', () => {
    expect(overSizeLimit(undefined)).toBe(false);
    expect(overSizeLimit(null)).toBe(false);
    expect(overSizeLimit(NaN)).toBe(false);
    expect(overSizeLimit(Infinity)).toBe(false);
  });
});

describe('crewOpsUserAgent', () => {
  it('names the app, version and repo', () => {
    expect(crewOpsUserAgent('0.3.0')).toBe('CrewOps/0.3.0 (+https://github.com/MaxZischka1/cachelog)');
  });

  it('falls back when the version is unknown and strips unsafe characters', () => {
    expect(crewOpsUserAgent(undefined)).toBe('CrewOps/unknown (+https://github.com/MaxZischka1/cachelog)');
    expect(crewOpsUserAgent('1.2 beta\n')).toBe('CrewOps/1.2beta (+https://github.com/MaxZischka1/cachelog)');
  });
});

describe('OPENFREEMAP_URL_MATCH', () => {
  const re = new RegExp(OPENFREEMAP_URL_MATCH);
  it('matches OpenFreeMap style, tile and font requests only', () => {
    expect(re.test('https://tiles.openfreemap.org/styles/liberty')).toBe(true);
    expect(re.test('https://tiles.openfreemap.org/planet/20250101_001001_pt/14/2900/5600.pbf')).toBe(true);
    expect(re.test('https://tiles.openfreemap.org/fonts/Noto%20Sans%20Bold/0-255.pbf')).toBe(true);
    expect(re.test('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/1/2/3')).toBe(false);
    expect(re.test('https://example.com/?u=https://tiles.openfreemap.org/')).toBe(false);
  });
});

describe('loweredZoomNote', () => {
  it('says plainly what was given up', () => {
    expect(loweredZoomNote(14, 16)).toMatch(/zoom 14 instead of 16/);
  });
});
