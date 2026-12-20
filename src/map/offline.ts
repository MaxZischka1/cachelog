import { OfflineManager, type OfflinePack } from '@maplibre/maplibre-react-native';
import type { Block, PlanContent } from '../core/types';
import { blockBounds, padBounds, toLngLatBounds } from './geo';
import { loweredZoomNote, overSizeLimit, planOfflineZoom, SIZE_LIMIT_NOTE } from './offlineLimits';
import { registerOpenFreeMapUserAgent } from './openFreeMapAgent';
import { BASEMAP_STYLE_URL, OFFLINE_MAX_ZOOM, OFFLINE_MIN_ZOOM, OFFLINE_PAD_M } from './style';

/** What a finished download had to give up to stay within OpenFreeMap's limits, in plain words. */
export interface OfflineDownloadResult {
  skipped: number;
  notes: string[];
}

/**
 * Downloads basemap tiles for the block area (padded ~1 km, zoom 10–16) for use without signal.
 * Replaces any earlier pack for the same block. `onProgress` receives 0–100.
 * Keeps within OpenFreeMap's offline rules (see offlineLimits.ts): lowers the top zoom until the
 * area is at most 3,000 tiles (refuses if that would leave it too coarse) and stops at 50 MB.
 * Resolves when the pack is complete or stopped at the size limit, with notes for the user;
 * rejects with a readable Error.
 */
export async function downloadOfflineRegion(
  block: Block,
  plan: PlanContent | null,
  onProgress?: (pct: number) => void,
): Promise<OfflineDownloadResult> {
  const b = blockBounds(block, plan);
  if (!b) {
    throw new Error('Nothing to download yet: import a block map or add pieces/caches first.');
  }
  const padded = padBounds(b, OFFLINE_PAD_M);
  const zoom = planOfflineZoom(padded, OFFLINE_MIN_ZOOM, OFFLINE_MAX_ZOOM);
  if (!zoom.ok) throw new Error(zoom.message);
  const notes = zoom.lowered ? [loweredZoomNote(zoom.maxZoom, OFFLINE_MAX_ZOOM)] : [];
  const bounds = toLngLatBounds(padded);
  registerOpenFreeMapUserAgent();

  // Drop older packs for this block so re-downloading doesn't pile up storage.
  try {
    const packs = await OfflineManager.getPacks();
    for (const p of packs) {
      if (p.metadata?.blockId === block.id) await OfflineManager.deletePack(p.id);
    }
  } catch {
    // Non-fatal: worst case an old pack lingers.
  }

  return new Promise<OfflineDownloadResult>((resolve, reject) => {
    let settled = false;
    let packId: string | null = null;
    const finish = (err?: Error, extra?: string) => {
      if (settled) return;
      settled = true;
      if (packId) OfflineManager.removeListener(packId);
      if (err) reject(err);
      else {
        onProgress?.(100);
        resolve({ skipped: 0, notes: extra ? [...notes, extra] : notes });
      }
    };

    OfflineManager.createPack(
      {
        mapStyle: BASEMAP_STYLE_URL,
        bounds,
        minZoom: OFFLINE_MIN_ZOOM,
        maxZoom: zoom.maxZoom,
        metadata: { blockId: block.id, name: block.name, createdAt: new Date().toISOString() },
      },
      (pack, status) => {
        if (settled) return;
        const pct = Number.isFinite(status.percentage) ? Math.max(0, Math.min(100, status.percentage)) : 0;
        onProgress?.(pct);
        if (status.state === 'complete') finish();
        else if (overSizeLimit(status.completedResourceSize)) {
          // OpenFreeMap allows 50 MB per download: stop here and keep what is saved.
          pack.pause().catch(() => undefined);
          finish(undefined, SIZE_LIMIT_NOTE);
        }
      },
      (_pack, error) => {
        finish(new Error(`Offline map download failed: ${error?.message || 'unknown error'}. Check your connection and try again.`));
      },
    )
      .then(async (pack: OfflinePack) => {
        packId = pack.id;
        if (settled) {
          OfflineManager.removeListener(pack.id);
          return;
        }
        // If everything was already cached, the "complete" event may fire before listeners attach.
        try {
          const st = await pack.status();
          if (st.state === 'complete') finish();
        } catch {
          // ignore; progress events will settle it
        }
      })
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e);
        finish(new Error(`Could not start offline map download: ${msg}`));
      });
  });
}
