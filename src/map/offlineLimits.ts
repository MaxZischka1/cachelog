/**
 * OpenFreeMap's offline download rules, as plain logic (no React Native imports).
 *
 * https://openfreemap.org/tos/ (checked Dec 2026): an offline download may be at most 3,000 tiles
 * and at most 50 MB, made with MapLibre Native's built-in offline download at its default
 * settings, and sent with a unique User-Agent identifying the app. Larger areas may be split into
 * separate user-started downloads within the same limits.
 */
import type { Bounds } from './geo';
import { countTilesForBounds } from './prefetch';

/** Most tiles one OpenFreeMap offline download may fetch. */
export const OPENFREEMAP_MAX_TILES = 3000;
/** Most bytes one OpenFreeMap offline download may fetch (50 MB, counted in decimal to stay under either reading). */
export const OPENFREEMAP_MAX_BYTES = 50_000_000;
/**
 * The lowest top zoom worth saving for a block (about 1:70,000, minor roads and water). If even this
 * goes over the tile limit the area is refused rather than saved too coarse to plant from.
 */
export const OPENFREEMAP_MIN_USEFUL_ZOOM = 13;
/** Matches OpenFreeMap requests (style, tiles, fonts, sprites); used as a native regex, so no flags. */
export const OPENFREEMAP_URL_MATCH = '^https?://tiles\\.openfreemap\\.org/';

const REPO_URL = 'https://github.com/MaxZischka1/cachelog';

/** The app's User-Agent for OpenFreeMap: `CrewOps/<version> (+repo)`. Version is trimmed to header-safe characters. */
export function crewOpsUserAgent(version: string | null | undefined): string {
  const v = (version ?? '').replace(/[^0-9A-Za-z.+-]/g, '') || 'unknown';
  return `CrewOps/${v} (+${REPO_URL})`;
}

export type ZoomPlan =
  /** Fits as asked, or after lowering the top zoom to `maxZoom`. */
  | { ok: true; maxZoom: number; tiles: number; lowered: boolean }
  /** Too big even at the lowest useful top zoom; `tiles` is the count there. */
  | { ok: false; tiles: number; message: string };

/**
 * Picks the highest top zoom (from `maxZoom` down to `minUsefulZoom`) whose tile count from
 * `minZoom` fits `limit`. Counts every zoom level as if it has its own tiles, which is the most a
 * download can fetch: levels past the basemap's own data are stretched, never fetched, so they only
 * make this cautious. Pure.
 */
export function planOfflineZoom(
  bounds: Bounds,
  minZoom: number,
  maxZoom: number,
  limit: number = OPENFREEMAP_MAX_TILES,
  minUsefulZoom: number = OPENFREEMAP_MIN_USEFUL_ZOOM,
): ZoomPlan {
  const floor = Math.max(minZoom, Math.min(minUsefulZoom, maxZoom));
  for (let z = maxZoom; z >= floor; z--) {
    const tiles = countTilesForBounds(bounds, minZoom, z);
    if (tiles <= limit) return { ok: true, maxZoom: z, tiles, lowered: z < maxZoom };
  }
  const tiles = countTilesForBounds(bounds, minZoom, floor);
  return {
    ok: false,
    tiles,
    message:
      `This area is too large to save offline: even without close-up detail it needs ${tiles.toLocaleString('en-US')} map tiles, ` +
      `and the free basemap allows ${limit.toLocaleString('en-US')} per download. Remove any map layer that reaches far beyond the block.`,
  };
}

/** Plain words for a lowered top zoom, for the "ready" message. */
export function loweredZoomNote(maxZoom: number, wantedMaxZoom: number): string {
  return (
    `To stay within the free basemap's limit of ${OPENFREEMAP_MAX_TILES.toLocaleString('en-US')} tiles per download, ` +
    `close-up detail was saved to zoom ${maxZoom} instead of ${wantedMaxZoom}. Closer views offline will look stretched.`
  );
}

/** Words for a download stopped at the size limit, for the "ready" message. */
export const SIZE_LIMIT_NOTE =
  'The download stopped at 50 MB, the most the free basemap allows in one download. Part of the area is saved; some spots may be blank without signal.';

/** True once a pack's downloaded bytes pass the limit. Missing or bad numbers never trip it. */
export function overSizeLimit(completedBytes: number | null | undefined, limit: number = OPENFREEMAP_MAX_BYTES): boolean {
  return typeof completedBytes === 'number' && Number.isFinite(completedBytes) && completedBytes > limit;
}
