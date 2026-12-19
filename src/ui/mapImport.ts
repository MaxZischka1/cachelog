/**
 * Shared "add a map to a block" flow, used by the main Import button, "Open in Blockline" and the
 * Map layers screen: import the file, save its layers on the block, offer its shapes as pieces.
 */
import { newId, nowIso, startWorkingDraft, updateDraft } from '../core/plan';
import type { Block, ID, Piece } from '../core/types';
import { importMapFile, type ImportProgress, type ImportResult } from '../import';
import { extensionOf } from '../import/helpers';
import { parseMapBounds } from '../import/mapBounds';
import type { Store } from '../core/store';
import { chooseSheet, confirm, promptText } from './alerts';
import { paint } from '../import/paint';
import { requestMapPlacement } from './mapPlacementController';
import { addPieces } from './planEdits';

const MAP_EXT = new Set(['pdf', 'tif', 'tiff', 'kml', 'kmz', 'geojson', 'shp', 'zip', 'jpg', 'jpeg', 'png']);

/** True for files that are maps (go to the map importer), not Blockline plan/update files. */
export function isMapFileName(name: string): boolean {
  return MAP_EXT.has(extensionOf(name));
}

/** "Block: E642840" / "Block Number: 0360" / "Opening Number: 5250930360" from the map's text. */
export function blockNameFromText(text: string[], fallback: string): string {
  const joined = text.join(' ').replace(/\s+/g, ' ');
  const pats = [/\bBlock(?:\s+(?:Number|No\.?|ID))?\s*[:#]\s*([A-Z]{0,3}\d[\w-]{2,})/i, /\bOpening(?:\s+(?:Number|No\.?))?\s*[:#]\s*(\d{4,})/i];
  for (const re of pats) {
    const m = re.exec(joined);
    if (m) return `Block ${m[1]}`;
  }
  return fallback.length > 40 ? `${fallback.slice(0, 38)}…` : fallback;
}

async function addPiecesToDraft(store: Store, blockId: ID, pieces: Piece[]): Promise<number> {
  const existing = (await store.getDraft(blockId)) ?? startWorkingDraft(blockId, await store.getLatestVersion(blockId));
  const names = new Set(existing.content.pieces.map((p) => p.name.toLowerCase()));
  const fresh = pieces.filter((p) => !names.has(p.name.toLowerCase()));
  await store.saveDraft(updateDraft(existing, addPieces(fresh)));
  return fresh.length;
}

export interface MapImportOutcome {
  block: Block;
  result: ImportResult;
  piecesAdded?: number;
}

/** Import a map file into a block (or a new block when `block` is null). Asks before adding pieces. */
export async function importMapIntoBlock(store: Store, block: Block | null, uri: string, name: string, onProgress?: ImportProgress): Promise<MapImportOutcome | null> {
  const result = await importMapFile(uri, name, {
    onProgress,
    pickPdfPage: async (pages, totalPages, georeferenced) => {
      const selection = await chooseSheet('Choose a map page',
        georeferenced === false
          ? 'Choose the page you want to use as a sketch background.'
          : `${pages.length} of ${totalPages} pages have geographic coordinates.`,
        pages.map(page => ({ label: `Page ${page}`, value: String(page) })),
      );
      return selection === undefined ? undefined : Number(selection);
    },
    placeMap: async (title, preview) => {
      const placement = requestMapPlacement({ name: title, block, preview });
      if (placement) return placement;
      const instructions = `Use a flat, north-up map. Crop out any border, title or legend first, or use coordinates for the edges of the whole image or PDF page.

Enter the west, south, east and north edges in WGS84 decimal degrees, separated by commas. Use negative numbers for longitudes west of Greenwich.

For example, -121.96, 53.06, -121.60, 53.50`;
      let value = '';
      let error = '';
      while (true) {
        const entered = await promptText(`Place ${title}`, error ? `${error}

${instructions}` : instructions, value);
        if (entered === undefined) return undefined;
        try {
          return parseMapBounds(entered);
        } catch (e) {
          value = entered;
          error = e instanceof Error ? e.message : String(e);
        }
      }
    },
  });
  if (!result) return null;
  const added = result.kind === 'geopdf' && result.outline ? [result.layer, result.outline] : [result.layer];
  onProgress?.({ label: 'Saving…', fraction: 0.75 });
  await paint();
  const target: Block = block
    ? { ...block, layers: [...block.layers, ...added] }
    : {
        id: newId(),
        name: blockNameFromText(result.kind === 'geopdf' ? result.text : [], result.layer.name),
        pricesCents: {},
        emergency: {},
        layers: added,
        createdAt: nowIso(),
      };
  await store.saveBlock(target);

  let piecesAdded: number | undefined;
  const pieces = result.kind === 'geopdf' || result.kind === 'vector' ? result.pieces : [];
  if (pieces.length > 0) {
    const src = result.kind === 'geopdf' ? result.outline?.name.split(': ').slice(1).join(': ') || 'the map' : 'the file';
    onProgress?.(null);
    // The crew boss draws the pieces; the map's own shapes are a guess at which layer is the
    // planting, so they go on the map as an outline to trace and are only added on request.
    const yes = await confirm(
      `Found ${pieces.length} shape${pieces.length === 1 ? '' : 's'} in “${src}”`,
      "They're on the map as an outline. Draw your pieces over it by hand, or add these shapes as pieces if they're the right ones.",
      'Add as pieces',
      false,
      'Draw them myself',
    );
    if (yes) {
      onProgress?.({ label: 'Adding the pieces…', fraction: 0.9 });
      await paint();
    }
    if (yes) piecesAdded = await addPiecesToDraft(store, target.id, pieces);
  }
  return { block: target, result, piecesAdded };
}
