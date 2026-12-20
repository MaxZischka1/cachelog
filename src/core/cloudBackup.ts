/**
 * Online copy of a crew boss phone. The boss's own tallies, corrections and pins live only on
 * that phone, so a lost or broken phone would otherwise lose the season's payroll records.
 *
 * The copy is the same whole-phone backup as the file in Settings, without map pictures. It is
 * saved under this phone's ID, so a replacement phone never overwrites the lost phone's copy.
 * Restoring goes through the normal backup restore, which only adds what is missing.
 */
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { makeBackup, parseBackup, serializeBackup, type ParsedBackup } from './backup';
import type { Store } from './store';

type Rpc = <T>(name: string, args: Record<string, unknown>) => Promise<T>;

/** How often a boss phone checks whether its records changed. */
export const CLOUD_BACKUP_INTERVAL = 10 * 60 * 1000;
export const CLOUD_BACKUP_MAX_BYTES = 10 * 1024 * 1024;
const STATE_KEY = 'cloud-backup:state';

/** `bytes` is the size of the phone's records at the last check, saved online or not. */
export type CloudBackupState = { hash?: string; checkedAt?: number; savedAt?: string; bytes?: number };
export type CloudBackupInfo = {
  deviceId: string; deviceName: string; savedAt: string; exportedAt: string;
  blocks: number; entries: number; bytes: number;
};
export type CloudBackupResult = 'saved' | 'unchanged' | 'not-due' | 'not-boss';

export async function readCloudBackupState(store: Store): Promise<CloudBackupState> {
  try {
    const raw = JSON.parse(await store.syncGet(STATE_KEY) ?? '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

/**
 * Upload this phone's records when they changed. Checks at most every ten minutes unless forced.
 * Throws when the upload fails, so the caller can show it; local records are never touched.
 */
export async function backupToCloud(store: Store, rpc: Rpc, { now = Date.now(), force = false } = {}): Promise<CloudBackupResult> {
  const settings = await store.getSettings();
  if (settings?.role !== 'crew-boss' || !settings.accountId) return 'not-boss';
  const state = await readCloudBackupState(store);
  if (!force && state.checkedAt && now >= state.checkedAt && now - state.checkedAt < CLOUD_BACKUP_INTERVAL) return 'not-due';
  const file = await makeBackup(store);
  const hash = bytesToHex(sha256(serializeBackup({ ...file, exportedAt: '' })));
  const bytes = utf8ToBytes(serializeBackup(file)).length;
  if (hash === state.hash) {
    await store.syncSet(STATE_KEY, JSON.stringify({ ...state, checkedAt: now, bytes }));
    return 'unchanged';
  }
  if (bytes > CLOUD_BACKUP_MAX_BYTES) {
    // Keep the size so the backup screen can explain it. The check is not marked done, so sync keeps reporting it.
    await store.syncSet(STATE_KEY, JSON.stringify({ ...state, bytes }));
    throw new Error(backupSizeNotice(bytes)!.message);
  }
  const result = await rpc<{ ok: boolean; savedAt?: string }>('save_phone_backup', { p_file: file });
  if (result?.ok !== true) throw new Error('The server did not confirm the online backup.');
  await store.syncSet(STATE_KEY, JSON.stringify({ hash, checkedAt: now, savedAt: result.savedAt ?? new Date(now).toISOString(), bytes }));
  return 'saved';
}

/** Past this share of the limit the crew boss is told before the online copy stops saving. */
export const CLOUD_BACKUP_WARN_SHARE = 0.8;
const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');

/** What to tell the crew boss about the size of the online copy, or null while there is plenty of room. */
export function backupSizeNotice(bytes: number | undefined, max = CLOUD_BACKUP_MAX_BYTES): { over: boolean; title: string; message: string } | null {
  if (!bytes || !(bytes >= max * CLOUD_BACKUP_WARN_SHARE)) return null;
  const size = `${mb(bytes)} MB of the ${mb(max)} MB limit`;
  if (bytes > max) return { over: true, title: 'Online backup not saved',
    message: `This phone’s records are ${mb(bytes)} MB, over the ${mb(max)} MB online limit, so the online copy could not be saved. Save an encrypted backup file from Settings instead and keep it somewhere safe.` };
  return { over: false, title: 'Online backup almost full',
    message: `This phone’s records use ${size}. Past the limit the online copy stops saving. Also save an encrypted backup file from Settings so a copy is kept when it does.` };
}

const isInfo = (b: unknown): b is CloudBackupInfo => {
  const v = b as CloudBackupInfo;
  return !!v && typeof v.deviceId === 'string' && !!v.deviceId && typeof v.deviceName === 'string' &&
    typeof v.savedAt === 'string' && Number.isSafeInteger(v.blocks) && Number.isSafeInteger(v.entries);
};

/** This account's online copies for the current crew, newest first. */
export async function listCloudBackups(rpc: Rpc): Promise<CloudBackupInfo[]> {
  const result = await rpc<{ backups: unknown }>('list_phone_backups', {});
  if (!Array.isArray(result?.backups) || !result.backups.every(isInfo)) throw new Error('Cannot read the online backups.');
  return result.backups;
}

/** Downloads one copy and checks it like a backup file. Restoring is left to the normal restore flow. */
export async function fetchCloudBackup(rpc: Rpc, deviceId: string): Promise<ParsedBackup & { text: string }> {
  const payload = await rpc<unknown>('fetch_phone_backup', { p_device: deviceId });
  const text = JSON.stringify(payload);
  const parsed = parseBackup(text);
  if (parsed.file.from.deviceId !== deviceId) throw new Error('The online backup is from a different phone.');
  return { ...parsed, text };
}
