import { sniffFile } from '../core/plan/planFile';
import { parseLogFile, type LogFile } from '../core/tally';
import type { Store } from '../core/store';

export interface BatchSource {
  name: string;
  read: () => Promise<string>;
}

export interface BatchResult {
  /** New log entries across all files. */
  added: number;
  /** People whose files brought something new. */
  authors: string[];
  nothingNew: string[];
  /** One line per file that was left alone, with why. */
  skipped: string[];
}

const NOT_UPDATE = 'not a crew update, open it by itself';
const NOT_TEXT = /\.(pdf|tiff?|kmz?|geojson|shp|zip|jpe?g|png|heic|mov|mp4)$/i;

/** What happened to one crew update file. 'saved' with nothing added means the phone had it all. */
export type UpdateOutcome =
  | { kind: 'saved'; author: string; blockName: string; added: number; pins: number }
  | { kind: 'skipped'; why: string };

/** Add one crew update file's entries to this phone's log. Never throws. */
export async function importUpdateText(store: Store, name: string, text: string): Promise<UpdateOutcome> {
  const skipped = (why: string): UpdateOutcome => ({ kind: 'skipped', why });
  if (sniffFile(text) !== 'updates') return skipped(NOT_UPDATE);
  let file: LogFile;
  try {
    file = parseLogFile(text);
  } catch (e) {
    return skipped(e instanceof Error && /newer version/.test(e.message) ? e.message : 'could not be read');
  }
  try {
    const block = await store.getBlock(file.blockId);
    if (!block) return skipped('for a block not on this phone');
    const before = new Set((await store.listLog(file.blockId)).map((e) => e.id));
    await store.appendLog(file.entries);
    const fresh = (await store.listLog(file.blockId)).filter((e) => !before.has(e.id));
    return { kind: 'saved', author: file.author, blockName: block.name, added: fresh.length, pins: fresh.filter((e) => e.type === 'pin').length };
  } catch {
    return skipped('could not be saved');
  }
}

export const emptyResult = (): BatchResult => ({ added: 0, authors: [], nothingNew: [], skipped: [] });

/** Fold one file's outcome into a running total. */
export function addOutcome(result: BatchResult, name: string, outcome: UpdateOutcome): void {
  if (outcome.kind === 'skipped') {
    result.skipped.push(`${name}: ${outcome.why}`);
    return;
  }
  const list = outcome.added > 0 ? result.authors : result.nothingNew;
  if (!list.includes(outcome.author)) list.push(outcome.author);
  result.added += outcome.added;
  result.nothingNew = result.nothingNew.filter((author) => !result.authors.includes(author));
}

/**
 * The end-of-day pile: every crew update in one go. Only updates are taken here, because plans,
 * suggestions and maps each ask a question and need to be opened alone.
 */
export async function importUpdateBatch(store: Store, sources: readonly BatchSource[], onFile?: (n: number, of: number, name: string) => void): Promise<BatchResult> {
  const result = emptyResult();
  let n = 0;
  for (const source of sources) {
    onFile?.(++n, sources.length, source.name);
    let outcome: UpdateOutcome;
    // Decide by what is inside, not the name: a renamed duplicate such as "Jess (1)" is still an update.
    // Maps and photos are never read as text.
    if (NOT_TEXT.test(source.name)) outcome = { kind: 'skipped', why: NOT_UPDATE };
    else {
      try {
        outcome = await importUpdateText(store, source.name, await source.read());
      } catch {
        outcome = { kind: 'skipped', why: 'could not be read' };
      }
    }
    addOutcome(result, source.name, outcome);
  }
  return result;
}

export function batchSummary(r: BatchResult): { title: string; message: string } {
  const title = r.authors.length === 0 ? (r.skipped.length && !r.nothingNew.length ? 'Nothing imported' : 'Nothing new') : r.authors.length === 1 ? `Updates from ${r.authors[0]}` : `Updates from ${r.authors.length} people`;
  const parts = [
    r.added ? `Added ${r.added} new entr${r.added === 1 ? 'y' : 'ies'}.` : null,
    r.nothingNew.length ? `Nothing new from ${r.nothingNew.join(', ')}.` : null,
    r.skipped.length ? `Not imported:\n${r.skipped.join('\n')}` : null,
  ].filter(Boolean);
  return { title, message: parts.join('\n\n') };
}
