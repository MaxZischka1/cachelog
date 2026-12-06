import { sniffFile } from '../core/plan/planFile';
import { parseLogFile } from '../core/tally';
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

/**
 * The end-of-day pile: every crew update in one go. Only updates are taken here, because plans,
 * suggestions and maps each ask a question and need to be opened alone.
 */
export async function importUpdateBatch(store: Store, sources: readonly BatchSource[]): Promise<BatchResult> {
  const result: BatchResult = { added: 0, authors: [], nothingNew: [], skipped: [] };
  const note = (list: string[], name: string) => {
    if (!list.includes(name)) list.push(name);
  };
  for (const source of sources) {
    const skip = (why: string) => result.skipped.push(`${source.name}: ${why}`);
    if (!/\.(cachelog|json)$/i.test(source.name)) {
      skip(NOT_UPDATE);
      continue;
    }
    try {
      const text = await source.read();
      if (sniffFile(text) !== 'updates') {
        skip(NOT_UPDATE);
        continue;
      }
      const file = parseLogFile(text);
      if (!(await store.getBlock(file.blockId))) {
        skip('for a block not on this phone');
        continue;
      }
      const before = (await store.listLog(file.blockId)).length;
      await store.appendLog(file.entries);
      const added = (await store.listLog(file.blockId)).length - before;
      result.added += added;
      note(added > 0 ? result.authors : result.nothingNew, file.author);
    } catch {
      skip('could not be read');
    }
  }
  result.nothingNew = result.nothingNew.filter((name) => !result.authors.includes(name));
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
