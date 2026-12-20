/**
 * Records left in an earlier workspace on this phone.
 *
 * Each account, company, crew and role opens its own database (see `workspaceFor`), so a crew
 * move or a change of role opens a new, empty one. The server only accepts counts for blocks of
 * the person's current crew, so entries cannot be carried into the new workspace and synced from
 * there. Instead they are listed here and handed to the crew boss of that time as an ordinary
 * crew update file, which that boss imports with the entries' original ids, phone and planter.
 *
 * Nothing here writes to, merges or deletes an earlier file. Files of another account are never
 * listed. The pre-account pilot file (`cachelog.db`) has no account, so it is listed for whoever
 * is signed in on this phone until something in it names a different account.
 */
import { isOwnEntry } from './backup';
import { unsentCount } from './countSync';
import type { Store } from './store';
import { makeLogFile, type LogFile } from './tally/logFile';
import type { DayString, DeviceSettings, ID, LogEntry, Role } from './types';

/** The database every phone used before sign-in existed. */
export const LEGACY_DB = 'cachelog.db';
const WORKSPACE_DB = /^[0-9a-f]{32}\.db$/;

/** Only the app's own record files. Other SQLite files (key-value storage, journals) are never opened. */
export const isWorkspaceFile = (name: string) => name === LEGACY_DB || WORKSPACE_DB.test(name);

export interface PreviousBlock {
  blockId: ID;
  name: string;
  /** Entries this person logged on this phone for the block. */
  entries: number;
  /** Of those, how many never reached the crew boss online. Null when that is not known (file or radio only, crew boss). */
  unsent: number | null;
}

export interface PreviousWorkspace {
  file: string;
  /** The pilot file from before sign-in. */
  legacy: boolean;
  role: Role;
  userName: string;
  firstDay: DayString;
  lastDay: DayString;
  entries: number;
  unsent: number;
  blocks: PreviousBlock[];
}

export interface PreviousScan {
  found: PreviousWorkspace[];
  /** Record files that could not be opened. Whose they are is unknown, so only the count is shown. */
  unreadable: number;
}

/** The person's own entries, by the same rule as "Send my day": this phone (or a restored earlier phone of theirs), and their own planter id. */
export function ownEntries(log: LogEntry[], settings: DeviceSettings): LogEntry[] {
  return log.filter(e => isOwnEntry(e, settings) && (settings.role !== 'planter' || !settings.planterId ||
    !('planterId' in e) || e.planterId === settings.planterId));
}

/** Whether `file` may be shown to `accountId`. Never another account's file. */
export function belongsTo(file: string, settings: DeviceSettings | null, accountId: string): settings is DeviceSettings {
  if (!settings || !accountId) return false;
  if (settings.accountId) return settings.accountId === accountId;
  return file === LEGACY_DB;
}

/** What an earlier file holds for this account, or null when it is someone else's or holds none of their entries. */
export async function describeWorkspace(file: string, store: Store, accountId: string): Promise<PreviousWorkspace | null> {
  const settings = await store.getSettings();
  if (!belongsTo(file, settings, accountId)) return null;
  const blocks: PreviousBlock[] = [];
  let firstDay = '', lastDay = '';
  for (const block of await store.listBlocks()) {
    const mine = ownEntries(await store.listLog(block.id), settings);
    if (!mine.length) continue;
    for (const e of mine) {
      if (!firstDay || e.day < firstDay) firstDay = e.day;
      if (e.day > lastDay) lastDay = e.day;
    }
    blocks.push({ blockId: block.id, name: block.name, entries: mine.length, unsent: await unsentCount(store, block.id) });
  }
  if (!blocks.length) return null;
  return {
    file, legacy: file === LEGACY_DB, role: settings.role, userName: settings.userName, firstDay, lastDay,
    entries: blocks.reduce((n, b) => n + b.entries, 0),
    unsent: blocks.reduce((n, b) => n + (b.unsent ?? 0), 0),
    blocks,
  };
}

/**
 * Every earlier record file on this phone with this account's entries in it, newest first.
 * `files` are the names in the database folder; `open` opens one by name.
 */
export async function findPreviousWorkspaces(opts: {
  accountId: string;
  currentFile: string;
  files: string[];
  open: (file: string) => Promise<Store>;
}): Promise<PreviousScan> {
  const scan: PreviousScan = { found: [], unreadable: 0 };
  if (!opts.accountId) return scan;
  for (const file of [...new Set(opts.files)].sort()) {
    if (file === opts.currentFile || !isWorkspaceFile(file)) continue;
    try {
      const found = await describeWorkspace(file, await opts.open(file), opts.accountId);
      if (found) scan.found.push(found);
    } catch {
      scan.unreadable += 1;
    }
  }
  scan.found.sort((a, b) => b.lastDay.localeCompare(a.lastDay) || a.file.localeCompare(b.file));
  return scan;
}

/**
 * A crew update file of this person's own entries for one block of an earlier workspace. The crew boss of
 * that time imports it like any other; entries keep their ids, phone and planter, so importing twice adds nothing.
 */
export async function previousUpdatesFile(file: string, store: Store, accountId: string, blockId: ID):
    Promise<{ file: LogFile; blockName: string; userName: string }> {
  const settings = await store.getSettings();
  if (!belongsTo(file, settings, accountId)) throw new Error('These records belong to another account.');
  const block = await store.getBlock(blockId);
  if (!block) throw new Error('That block is no longer in these records.');
  const mine = ownEntries(await store.listLog(blockId), settings);
  if (!mine.length) throw new Error('There are no entries of yours for that block.');
  return { file: makeLogFile(blockId, settings.deviceId, settings.userName, mine), blockName: block.name, userName: settings.userName };
}
