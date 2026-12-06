import { Directory, File, Paths } from 'expo-file-system';
import { newId } from '../core/plan/ids';
import type { Block, MapLayer, PlanFile, RasterLayer } from '../core/types';

/**
 * Raster layers point at image files on the crew boss's phone. When sharing, pack each image into
 * the plan file as base64; when importing, write them into this phone's maps folder and repoint
 * imageUri. Layers whose image is missing are dropped so the map never shows a broken overlay.
 */

export async function attachImages(file: PlanFile, onImage?: (n: number, of: number, name: string) => void): Promise<{ file: PlanFile; missing: string[] }> {
  const images: Record<string, string> = {};
  const missing: string[] = [];
  const total = file.block.layers.filter((l) => l.kind === 'raster').length;
  let n = 0;
  for (const layer of file.block.layers) {
    if (layer.kind !== 'raster') continue;
    onImage?.(++n, total, layer.name);
    try {
      const f = new File(layer.imageUri);
      if (!f.exists) throw new Error('missing');
      images[layer.id] = await f.base64();
    } catch {
      missing.push(layer.name);
    }
  }
  return { file: Object.keys(images).length ? { ...file, images } : file, missing };
}

export async function extractImages(file: PlanFile, previous?: Block | null): Promise<{ block: Block; dropped: string[] }> {
  let dir: Directory | undefined;
  const dropped: string[] = [];
  const layers: Block['layers'] = [];
  for (const layer of file.block.layers) {
    if (layer.kind !== 'raster') {
      layers.push(layer);
      continue;
    }
    const data = file.images?.[layer.id];
    if (!data) {
      dropped.push(layer.name);
      continue;
    }
    const ext = /\.jpe?g$/i.test(layer.imageUri) ? 'jpg' : 'png';
    const existing = previous?.layers.find((l): l is RasterLayer => l.id === layer.id && l.kind === 'raster');
    if (existing) {
      const local = new File(existing.imageUri);
      if (local.exists && await local.base64() === data) {
        layers.push({ ...layer, imageUri: local.uri });
        continue;
      }
    }
    // Write to a fresh local name so an interrupted import preserves the active map.
    if (!dir) {
      dir = new Directory(Paths.document, 'maps');
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    }
    const out = new File(dir, `${newId()}.${ext}`);
    out.create();
    try {
      await out.write(data, { encoding: 'base64' });
    } catch (error) {
      if (out.exists) out.delete();
      throw error;
    }
    layers.push({ ...layer, imageUri: out.uri });
  }
  return { block: { ...file.block, layers }, dropped };
}

/** Restore missing raster images on reimport of the same publication, preserving local edits. */
export async function restoreMissingMaps(file: PlanFile, local: Block) {
  const existing = new Map(local.layers.map((layer) => [layer.id, layer]));
  const missing = file.block.layers.filter((layer) => {
    if (layer.kind !== 'raster' || !file.images?.[layer.id]) return false;
    const saved = existing.get(layer.id);
    return !saved || (saved.kind === 'raster' && !new File(saved.imageUri).exists);
  });
  if (!missing.length) return null;
  const restored = await extractImages({ ...file, block: { ...file.block, layers: missing } });
  const byId = new Map(restored.block.layers.map((layer) => [layer.id, layer]));
  const layers: MapLayer[] = local.layers.map((layer) => byId.get(layer.id) ?? layer);
  layers.push(...restored.block.layers.filter((layer) => !existing.has(layer.id)));
  return { block: { ...local, layers }, count: restored.block.layers.length };
}
