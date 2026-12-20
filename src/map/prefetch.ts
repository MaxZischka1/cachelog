/**
 * Offline basemap for the picture map (Expo Go and other builds without MapLibre): download the
 * tiles around the block into the same on-phone tile cache the map reads from, so the area shows
 * without signal, from the same basemap the map shows there (NRCan in Canada, USGS elsewhere). Tiles
 * the server does not have are skipped.
 */
import type { Block, PlanContent } from '../core/types';
import { blockBounds, padBounds, type Bounds } from './geo';
import { basemapFor, OFFLINE_MAX_ZOOM, OFFLINE_MIN_ZOOM, OFFLINE_PAD_M } from './style';
import type { TileRef, TileSource } from './tiles';

/** More than this is not a block; refuse rather than fill the phone. */
export const MAX_PREFETCH_TILES = 3000;
/** Tile downloads in flight at once. */
export const PREFETCH_CONCURRENCY = 6;

function tileX(lng: number, z: number): number {
  return Math.floor(((lng + 180) / 360) * 2 ** z);
}

function tileY(lat: number, z: number): number {
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

/** How many Web Mercator tiles cover the box from minZ to maxZ, without listing them. Pure. */
export function countTilesForBounds([[w, s], [e, n]]: Bounds, minZ: number, maxZ: number): number {
  let total = 0;
  for (let z = minZ; z <= maxZ; z++) {
    const last = 2 ** z - 1;
    const x0 = Math.max(0, tileX(w, z)), x1 = Math.min(last, tileX(e, z));
    const y0 = Math.max(0, tileY(n, z)), y1 = Math.min(last, tileY(s, z));
    if (x1 >= x0 && y1 >= y0) total += (x1 - x0 + 1) * (y1 - y0 + 1);
  }
  return total;
}

/** Every Web Mercator tile covering the box, from minZ to maxZ, coarse levels first. Pure. */
export function tilesForBounds([[w, s], [e, n]]: Bounds, minZ: number, maxZ: number): TileRef[] {
  const out: TileRef[] = [];
  for (let z = minZ; z <= maxZ; z++) {
    const last = 2 ** z - 1;
    const x0 = Math.max(0, tileX(w, z)), x1 = Math.min(last, tileX(e, z));
    const y0 = Math.max(0, tileY(n, z)), y1 = Math.min(last, tileY(s, z));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push({ z, x, y });
  }
  return out;
}

export interface PrefetchResult {
  saved: number;
  /** Tiles the server has no picture for, or that failed. */
  skipped: number;
}

/**
 * Download the basemap around the block for use without signal. `onProgress` gets 0–100.
 * Rejects with a readable Error when there is nothing to fetch or nothing could be saved.
 */
export async function prefetchBasemap(
  block: Block,
  plan: PlanContent | null,
  onProgress?: (pct: number) => void,
  src?: TileSource,
  fetchTile: (src: TileSource, t: TileRef) => Promise<string | null> = (s, t) => require('./tileCache').tileUri(s, t),
): Promise<PrefetchResult> {
  const b = blockBounds(block, plan);
  if (!b) throw new Error('Nothing to download yet: import a block map or draw a piece first.');
  const [[w, s], [e, n]] = b;
  const source = src ?? basemapFor([(w + e) / 2, (s + n) / 2]);
  const tiles = tilesForBounds(padBounds(b, OFFLINE_PAD_M), Math.max(OFFLINE_MIN_ZOOM, source.minZoom), Math.min(OFFLINE_MAX_ZOOM, source.maxZoom));
  if (tiles.length > MAX_PREFETCH_TILES) {
    throw new Error(`This block's area is too large to save offline (${tiles.length} map tiles). Remove any map layer that covers far more than the block.`);
  }
  let done = 0;
  let saved = 0;
  onProgress?.(0);
  // A few downloads at a time: thousands at once stall a phone on weak signal and look like abuse
  // to free tile servers. One failed tile is counted as skipped rather than ending the download.
  let next = 0;
  const worker = async () => {
    while (next < tiles.length) {
      const t = tiles[next++];
      let uri: string | null = null;
      try {
        uri = await fetchTile(source, t);
      } catch {
        uri = null;
      }
      if (uri) saved += 1;
      done += 1;
      onProgress?.(Math.round((done / tiles.length) * 100));
    }
  };
  await Promise.all(Array.from({ length: Math.min(PREFETCH_CONCURRENCY, tiles.length) }, worker));
  if (saved === 0) throw new Error('No basemap could be downloaded. Check your connection and try again.');
  return { saved, skipped: tiles.length - saved };
}
