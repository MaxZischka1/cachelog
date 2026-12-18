import { OfflineManager, type OfflinePack } from '@maplibre/maplibre-react-native';
import type { Block, PlanContent } from '../core/types';
import { blockBounds, padBounds, toLngLatBounds } from './geo';
import { BASEMAP_STYLE_URL, OFFLINE_MAX_ZOOM, OFFLINE_MIN_ZOOM, OFFLINE_PAD_M } from './style';

const active = new Set<string>();
const STALL_MS = 120_000;

async function discard(id: string) {
  // An interrupted cleanup can be retried on the next successful refresh.
  try { await OfflineManager.deletePack(id); } catch { /* best effort */ }
}

/** Keep the existing offline copy available until MapLibre confirms its replacement. */
export async function downloadOfflineRegion(
  block: Block,
  plan: PlanContent | null,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const b = blockBounds(block, plan);
  if (!b) throw new Error('Import a block map or add pieces or caches first.');
  if (active.has(block.id)) throw new Error('This block is already downloading.');
  active.add(block.id);
  try {
    const packs = await OfflineManager.getPacks().catch(() => []);
    const previous = packs.filter(p => p.metadata?.blockId === block.id);
    const id = await downloadPack(block, toLngLatBounds(padBounds(b, OFFLINE_PAD_M)), onProgress);
    for (const old of previous) {
      if (old.id !== id) await discard(old.id);
    }
    onProgress?.(100);
  } finally {
    active.delete(block.id);
  }
}

function downloadPack(block: Block, bounds: ReturnType<typeof toLngLatBounds>, onProgress?: (pct: number) => void) {
  return new Promise<string>((resolve, reject) => {
    let packId: string | undefined;
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    let completed = -1;
    function finish(id: string | undefined, error?: Error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (id) OfflineManager.removeListener(id);
      if (error) {
        if (id) void discard(id);
        reject(error);
      } else if (id) resolve(id);
    }
    function watch() {
      clearTimeout(timer);
      timer = setTimeout(() => finish(packId, new Error('Download stalled. Check your connection and try again.')), STALL_MS);
    }
    watch();
    OfflineManager.createPack(
      {
        mapStyle: BASEMAP_STYLE_URL,
        bounds,
        minZoom: OFFLINE_MIN_ZOOM,
        maxZoom: OFFLINE_MAX_ZOOM,
        metadata: { blockId: block.id, name: block.name, createdAt: new Date().toISOString() },
      },
      (pack, status) => {
        if (settled) return;
        packId = pack.id;
        if (status.state === 'complete') return finish(pack.id);
        if (status.completedResourceCount > completed) {
          completed = status.completedResourceCount;
          watch();
        }
        if (Number.isFinite(status.percentage)) onProgress?.(Math.max(0, Math.min(99, status.percentage)));
      },
      (pack, error) => {
        if (settled) return;
        packId = pack.id;
        finish(pack.id, new Error(error?.message || 'Check your connection and try again.'));
      },
    ).then(async (pack: OfflinePack) => {
      if (settled) {
        // Creation finished after the timeout, without a progress event.
        if (!packId) {
          OfflineManager.removeListener(pack.id);
          await discard(pack.id);
        }
        return;
      }
      packId = pack.id;
      // A fully cached region may complete before listeners attach.
      const status = await pack.status().catch(() => null);
      if (status?.state === 'complete') finish(pack.id);
    }).catch((error: unknown) => finish(packId, error instanceof Error ? error : new Error(String(error))));
  });
}
