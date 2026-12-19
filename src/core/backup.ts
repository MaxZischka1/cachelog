/**
 * Whole-phone backup: every block with its plan versions, unpublished draft and full log, in one file.
 *
 * Left out on purpose: radio pairings, keys and receipts (they belong to this phone's own radio
 * sessions), and this phone's name, role, ID and appearance.
 *
 * Restoring only adds. It never replaces or deletes, never takes another phone's ID, and can be run
 * twice with the same result. Pure logic: map pictures are written by `BackupMaps`, passed in.
 */
import { receivedSnapshotKey } from './fieldSync';
import { includesPlanter, signedPlanter } from './planterAccess';
import type { Store } from './store';
import { parsePlanFile } from './plan/planFile';
import { isValidLogEntry } from './tally/logFile';
import type { Block, DeviceSettings, Draft, ID, LogEntry, PlanVersion, Role } from './types';

export const BACKUP_FILE_EXTENSION = '.backup.cachelog';

export interface BackupBlock {
  /** Null when the block itself is damaged; its log is still kept. */
  block: Block | null;
  blockId: ID;
  versions: PlanVersion[];
  /** Offline metadata for received shifts. Identical current pictures use the block's images. */
  snapshots?: { version: number; block: Block; images?: Record<ID, string> }[];
  draft?: Draft;
  log: LogEntry[];
  /** Raster map pictures, base64, by layer id. Left out when they are too big. */
  images?: Record<ID, string>;
}

export interface BackupFile {
  format: 'cachelog-backup';
  formatVersion: 1;
  exportedAt: string;
  /**
   * Whose phone it was. Shown to the person restoring; never copied into this phone's settings
   * (except that a planter may choose to count the old deviceId as their own, see `canAdoptFormerDevice`).
   * `planterId` is absent in older backups.
   */
  from: { deviceId: string; userName: string; role: Role; planterId?: ID; accountId?: ID; workspaceId?: ID };
  activeBlockId?: ID;
  blocks: BackupBlock[];
}

export class BackupFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupFileError';
    Object.setPrototypeOf(this, BackupFileError.prototype);
  }
}

export async function makeBackup(store: Store): Promise<BackupFile> {
  const settings = await store.getSettings();
  if (!settings) throw new Error('Set up this phone first.');
  const blocks: BackupBlock[] = [];
  for (const block of await store.listBlocks()) {
    const draft = await store.getDraft(block.id);
    const versions = await store.listVersions(block.id);
    const snapshots: NonNullable<BackupBlock['snapshots']> = [];
    for (const { version } of versions) {
      const raw = await store.syncGet(receivedSnapshotKey(block.id, version));
      if (raw) snapshots.push({ version, block: JSON.parse(raw) });
    }
    blocks.push({
      block,
      blockId: block.id,
      versions,
      ...(snapshots.length ? { snapshots } : {}),
      ...(draft ? { draft } : {}),
      log: await store.listLog(block.id),
    });
  }
  return {
    format: 'cachelog-backup',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    from: { deviceId: settings.deviceId, userName: settings.userName, role: settings.role,
      accountId: settings.accountId, workspaceId: settings.workspaceId,
      ...(settings.role === 'planter' && settings.planterId ? { planterId: settings.planterId } : {}) },
    ...(settings.activeBlockId ? { activeBlockId: settings.activeBlockId } : {}),
    blocks,
  };
}

export const serializeBackup = (f: BackupFile): string => JSON.stringify(f);

// ---------- reading ----------

const stubContent = (blockId: ID) => ({ blockId, day: '2026-01-01', planters: [], caches: [], pieces: [], assignments: [], hazards: [] });
const stubBlock = (id: ID): Block => ({ id, name: '', pricesCents: {}, emergency: {}, layers: [], createdAt: '' });
const stubVersion = (blockId: ID): PlanVersion => ({ blockId, version: 1, parentVersion: null, publishedAt: '', author: '', content: stubContent(blockId) });

/** Reuses the plan file checks, so a backed-up block or version is held to the same rules as a shared one. */
function blockProblem(block: unknown): string | null {
  try {
    parsePlanFile(JSON.stringify({ format: 'cachelog-plan', formatVersion: 1, exportedAt: 'x', block, version: stubVersion((block as Block).id) }));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'unreadable';
  }
}

function versionProblem(blockId: ID, version: unknown): string | null {
  try {
    parsePlanFile(JSON.stringify({ format: 'cachelog-plan', formatVersion: 1, exportedAt: 'x', block: stubBlock(blockId), version }));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'unreadable';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface ParsedBackup {
  file: BackupFile;
  /** What was left out because it could not be read, one plain line each. */
  damaged: string[];
}

/** Whole-file problems throw; a damaged block, version, draft or log entry is dropped and listed. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new BackupFileError("This backup file couldn't be read. It may be damaged or only partly received.");
  }
  if (!isObj(raw) || raw.format !== 'cachelog-backup') throw new BackupFileError("This file isn't a Blockline backup.");
  if (typeof raw.formatVersion !== 'number' || raw.formatVersion > 1) {
    throw new BackupFileError('This backup was made with a newer version of Blockline. Update the app, then open it again.');
  }
  const from = raw.from;
  if (!Array.isArray(raw.blocks) || typeof raw.exportedAt !== 'string' || !isObj(from) || typeof from.userName !== 'string' || typeof from.deviceId !== 'string') {
    throw new BackupFileError("This backup file is damaged and can't be restored.");
  }
  const damaged: string[] = [];
  const blocks: BackupBlock[] = [];
  raw.blocks.forEach((entry: unknown, i) => {
    if (!isObj(entry)) return void damaged.push(`Block ${i + 1}: unreadable`);
    const id = isObj(entry.block) && typeof entry.block.id === 'string' ? entry.block.id : typeof entry.blockId === 'string' ? entry.blockId : null;
    if (!id) return void damaged.push(`Block ${i + 1}: unreadable`);
    const name = isObj(entry.block) && typeof entry.block.name === 'string' && entry.block.name ? entry.block.name : `Block ${i + 1}`;
    const out: BackupBlock = { block: null, blockId: id, versions: [], log: [] };
    if (isObj(entry.block) && blockProblem(entry.block) === null) {
      out.block = entry.block as unknown as Block;
      if (isObj(entry.images)) {
        out.images = Object.fromEntries(Object.entries(entry.images).filter(([, d]) => typeof d === 'string' && d.length > 0)) as Record<ID, string>;
      }
    } else damaged.push(`${name}: the block itself can't be read, so only its log entries are restored`);
    for (const v of Array.isArray(entry.versions) ? entry.versions : []) {
      const n = isObj(v) && typeof v.version === 'number' ? `v${v.version}` : 'a version';
      if (isObj(v) && v.blockId === id && versionProblem(id, v) === null) out.versions.push(v as unknown as PlanVersion);
      else damaged.push(`${name}: plan ${n} can't be read`);
    }
    const known = new Set(out.versions.map(v => v.version));
    for (const snap of Array.isArray(entry.snapshots) ? entry.snapshots : []) {
      if (!isObj(snap) || typeof snap.version !== 'number' || !known.delete(snap.version) ||
          !isObj(snap.block) || snap.block.id !== id || blockProblem(snap.block) !== null) {
        damaged.push(name + ' has an unreadable historical map or rate record.');
        continue;
      }
      const images = isObj(snap.images) ? Object.fromEntries(Object.entries(snap.images)
        .filter(([, d]) => typeof d === 'string' && d.length > 0)) as Record<ID, string> : undefined;
      (out.snapshots ??= []).push({ version: snap.version, block: snap.block as unknown as Block, images });
    }
    if (entry.draft !== undefined) {
      const d = entry.draft;
      const ok = isObj(d) && d.blockId === id && (d.baseVersion === null || Number.isInteger(d.baseVersion)) && typeof d.updatedAt === 'string' &&
        versionProblem(id, { ...stubVersion(id), content: d.content }) === null;
      if (ok) out.draft = d as unknown as Draft;
      else damaged.push(`${name}: the unpublished draft can't be read`);
    }
    let badEntries = 0;
    for (const e of Array.isArray(entry.log) ? entry.log : []) {
      if (isValidLogEntry(e, id)) out.log.push(e);
      else badEntries += 1;
    }
    if (badEntries) damaged.push(`${name}: ${badEntries} log entr${badEntries === 1 ? 'y' : 'ies'} can't be read`);
    blocks.push(out);
  });
  const file: BackupFile = {
    format: 'cachelog-backup',
    formatVersion: 1,
    exportedAt: raw.exportedAt,
    from: { deviceId: from.deviceId, userName: from.userName,
      accountId: typeof from.accountId === 'string' ? from.accountId : undefined,
      workspaceId: typeof from.workspaceId === 'string' ? from.workspaceId : undefined,
      role: from.role === 'crew-boss' ? 'crew-boss' : 'planter', ...(typeof from.planterId === 'string' && from.planterId ? { planterId: from.planterId } : {}) },
    ...(typeof raw.activeBlockId === 'string' ? { activeBlockId: raw.activeBlockId } : {}),
    blocks,
  };
  return { file, damaged };
}

export function describeBackup(file: BackupFile) {
  return {
    blocks: file.blocks.filter((b) => b.block).length,
    versions: file.blocks.reduce((n, b) => n + b.versions.length, 0),
    entries: file.blocks.reduce((n, b) => n + b.log.length, 0),
    drafts: file.blocks.filter((b) => b.draft).length,
  };
}

// ---------- restoring ----------

/** Writes map pictures onto this phone. Supplied by the app; a fake in tests. */
export interface BackupMaps {
  /** A block ready to save, its raster layers pointing at pictures written here. `dropped` names layers with no picture. */
  unpack(block: Block, images: Record<ID, string> | undefined, previous?: Block | null): Promise<{ block: Block; dropped: string[] }>;
  /** Bring back pictures a local block has lost. Null when nothing was missing. */
  repair(local: Block, backed: Block, images: Record<ID, string> | undefined): Promise<{ block: Block; count: number } | null>;
}

export interface RestoreReport {
  blocksAdded: string[];
  versionsAdded: number;
  entriesAdded: number;
  draftsAdded: number;
  mapsRestored: number;
  /** This phone now counts the backup's phone as an earlier phone of the same planter. */
  formerDeviceAdopted: boolean;
  /** Plain-language lines about things kept as they were or left out. */
  notes: string[];
}

export interface RestoreOptions {
  /** The person confirmed these bag-ups were logged on another phone of theirs. Ignored unless `canAdoptFormerDevice` agrees. */
  adoptFormerDevice?: boolean;
  /** Called before each block is restored: which one (from 1), of how many, and its name. */
  onBlock?: (n: number, of: number, name: string) => void;
}

/** Keep signed-in restores in the same workspace, even when names and device IDs match.
 * Backup files are portable JSON. These checks prevent accidental mixing, not file tampering. */
export function checkBackupOwner(file: BackupFile, settings: DeviceSettings | null) {
  const { from } = file;
  if (!settings) throw new BackupFileError('Sign in before restoring a backup.');
  if (!settings.accountId || !settings.workspaceId || settings.accountId !== from.accountId ||
      settings.workspaceId !== from.workspaceId || settings.role !== from.role) {
    throw new BackupFileError('Restore a backup made with this account, workspace and role. Older backups without account details cannot be restored here.');
  }
  if (settings.role === 'planter') {
    const id = signedPlanter(settings);
    if (!id || id !== from.planterId || file.blocks.some(b => b.draft ||
        b.versions.some(v => !includesPlanter(v, settings)) ||
        b.log.some(e => (e.type === 'bagup' || e.type === 'tally' || e.type === 'plan-read') && e.planterId !== id))) {
      throw new BackupFileError('This backup contains records outside your planter account.');
    }
  }
}

export async function restoreBackup(store: Store, file: BackupFile, maps: BackupMaps, opts: RestoreOptions = {}): Promise<RestoreReport> {
  checkBackupOwner(file, await store.getSettings());
  const report: RestoreReport = { blocksAdded: [], versionsAdded: 0, entriesAdded: 0, draftsAdded: 0, mapsRestored: 0, formerDeviceAdopted: false, notes: [] };
  let n = 0;
  for (const item of file.blocks) {
    const local = await store.getBlock(item.blockId);
    const name = item.block?.name ?? local?.name ?? 'a block';
    opts.onBlock?.(++n, file.blocks.length, name);

    // Plan versions: add numbers this phone lacks. If history differs, keep this phone's plans.
    const have = new Map((await store.listVersions(item.blockId)).map((v) => [v.version, v]));
    const diverged = item.versions.some((v) => {
      const mine = have.get(v.version);
      return !!mine && mine.publishedAt !== v.publishedAt;
    });
    if (diverged) {
      report.notes.push(`${name}: this phone's plan history differs from the backup, so its plans were kept and none were added.`);
    } else {
      for (const v of item.versions) {
        if (have.has(v.version)) continue;
        await store.addVersion(v);
        report.versionsAdded += 1;
      }
    }

    // Log: matched by id, so entries already here are ignored. Attribution (deviceId) is kept as written.
    const before = new Set((await store.listLog(item.blockId)).map((e) => e.id));
    await store.appendLog(item.log);
    report.entriesAdded += (await store.listLog(item.blockId)).filter((e) => !before.has(e.id)).length;

    // Draft: only for a block new to this phone, and only when its base plan is here.
    const isNew = !local && !!item.block;
    if (isNew && item.draft && !(await store.getDraft(item.blockId))) {
      const base = item.draft.baseVersion;
      if (!diverged && (base === null || (await store.getVersion(item.blockId, base)))) {
        await store.saveDraft(item.draft);
        report.draftsAdded += 1;
      } else report.notes.push(`${name}: the unpublished draft was left out because the plan it started from isn't on this phone.`);
    }

    // Current block before its historical maps, so matching images can be reused.
    if (item.block && !local) {
      const { block, dropped } = await maps.unpack(item.block, item.images);
      await store.saveBlock(block);
      report.blocksAdded.push(item.block.name);
      if (dropped.length) report.notes.push(`${name}: map pictures not in the backup: ${dropped.join(', ')}. Open the plan file again to get them.`);
    } else if (item.block && local) {
      const repair = await maps.repair(local, item.block, item.images);
      if (repair) {
        await store.saveBlock(repair.block);
        report.mapsRestored += repair.count;
      }
    }
    if (!diverged && item.block && item.snapshots?.length) {
      const current = await store.getBlock(item.blockId);
      for (const snap of item.snapshots) {
        const key = receivedSnapshotKey(item.blockId, snap.version);
        if (await store.syncGet(key)) continue;
        const images = new Map(Object.entries(snap.images ?? {}));
        for (const layer of snap.block.layers) {
          if (layer.kind === 'raster' && item.images?.[layer.id] && item.block.layers.some(l =>
            l.kind === 'raster' && l.id === layer.id && l.imageUri === layer.imageUri)) {
            images.set(layer.id, item.images[layer.id]);
          }
        }
        const { block, dropped } = await maps.unpack(snap.block, Object.fromEntries(images), current);
        if (dropped.length) report.notes.push(name + ' v' + snap.version + ' is missing pictures: ' + dropped.join(', '));
        await store.syncSet(key, JSON.stringify(block));
      }
    }
  }

  let settings = await store.getSettings();
  if (settings && opts.adoptFormerDevice && canAdoptFormerDevice(file, settings)) {
    // Checked again here, so a caller cannot adopt an ID the rules above would refuse.
    const pair = { deviceId: file.from.deviceId, planterId: settings.planterId as ID };
    const known = (settings.formerDevices ?? []).some((d) => d.deviceId === pair.deviceId && d.planterId === pair.planterId);
    if (!known) settings = { ...settings, formerDevices: [...(settings.formerDevices ?? []), pair] };
    await store.saveSettings(settings);
    report.formerDeviceAdopted = true;
  }
  if (settings) {
    const current = settings.activeBlockId ? await store.getBlock(settings.activeBlockId) : null;
    if (!current) {
      const wanted = file.activeBlockId && (await store.getBlock(file.activeBlockId));
      const first = wanted ? wanted.id : file.blocks.find((b) => b.block)?.blockId;
      if (first && (await store.getBlock(first))) await store.saveSettings({ ...settings, activeBlockId: first });
    }
  }
  return report;
}

/**
 * Whether the backup's phone can be counted as this planter's own earlier phone. Only a planter phone
 * restoring a planter backup of the SAME planter qualifies. A crew boss phone never does, so opening a
 * planter's backup cannot turn that planter's entries into the boss's.
 */
export function canAdoptFormerDevice(file: BackupFile, settings: DeviceSettings): boolean {
  const mine = signedPlanter(settings);
  if (!mine || file.from.planterId !== mine || file.from.accountId !== mine ||
      !settings.workspaceId || settings.workspaceId !== file.from.workspaceId) return false;
  if (file.from.role !== 'planter' || !file.from.deviceId || file.from.deviceId === settings.deviceId) return false;
  return !file.blocks.some(b => b.log.some(e =>
    e.deviceId === file.from.deviceId && 'planterId' in e && e.planterId && e.planterId !== mine));
}

/** Earlier phones that still count as this planter's own: only while this phone is a planter phone for that same planter. */
export function formerDeviceIds(settings: Pick<DeviceSettings, 'role' | 'planterId' | 'formerDevices'> | null | undefined): string[] {
  if (!settings || settings.role !== 'planter' || !settings.planterId) return [];
  return (settings.formerDevices ?? []).filter((d) => d.planterId === settings.planterId).map((d) => d.deviceId);
}

/** Logged on this phone, or on an earlier phone of this same planter. Used by "Send my day" and the radio. */
export function isOwnEntry(entry: LogEntry, settings: Pick<DeviceSettings, 'deviceId' | 'role' | 'planterId' | 'formerDevices'>): boolean {
  if (entry.deviceId === settings.deviceId) return true;
  if (!formerDeviceIds(settings).includes(entry.deviceId)) return false;
  const named = 'planterId' in entry ? entry.planterId : undefined;
  return named === undefined || named === settings.planterId;
}

export function restoreSummary(report: RestoreReport, damaged: string[], opts: { fromAnotherPhone: boolean; role: Role }): { title: string; message: string } {
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    report.blocksAdded.length ? plural(report.blocksAdded.length, 'block') : null,
    report.versionsAdded ? plural(report.versionsAdded, 'plan version') : null,
    report.entriesAdded ? plural(report.entriesAdded, 'log entry', 'log entries') : null,
    report.draftsAdded ? plural(report.draftsAdded, 'unpublished draft') : null,
    report.mapsRestored ? plural(report.mapsRestored, 'map picture') : null,
  ].filter((p): p is string => !!p);
  const lines = [parts.length ? `Added ${parts.join(', ')}.` : 'Nothing new: this phone already has everything in the backup that can be added.'];
  lines.push('Nothing on this phone was replaced or deleted.');
  if (report.notes.length) lines.push(report.notes.join('\n'));
  if (damaged.length) lines.push(`Left out because they can't be read:\n${damaged.join('\n')}`);
  if (report.formerDeviceAdopted) {
    lines.push('Bag-ups from your other phone now count as yours. Sync, the radio and a shared file include them.');
  } else if (opts.fromAnotherPhone && opts.role === 'planter') {
    lines.push("Entries from the other phone keep that phone's name on them, so sync, the radio and a shared file leave them out.");
  }
  return { title: damaged.length ? 'Backup restored, with problems' : 'Backup restored', message: lines.join('\n\n') };
}

/** Makes sure every part of a backup would survive being read back, so the person is told before sending it. */
export function backupProblems(file: BackupFile): string[] {
  // Pictures are not checked, so they are not copied.
  return parseBackup(serializeBackup({ ...file, blocks: file.blocks.map(({ images: _images, ...b }) => ({
    ...b, snapshots: b.snapshots?.map(({ version, block }) => ({ version, block })),
  })) })).damaged;
}
