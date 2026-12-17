import { SQLiteStorage } from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import type { Store } from '../core/store';
import { isValidLogEntry } from '../core/tally/logFile';
import type { DeviceSettings, LogEntry } from '../core/types';

// Keep the journal outside any open transaction on the field database.
const native = Platform.OS === 'web' ? null : new SQLiteStorage('field-writes.db');

function remove(key: string) {
  if (native) native.removeItemSync(key);
  else localStorage.removeItem(key);
}

export function stageEntry(workspace: string, entry: LogEntry) {
  const key = 'field-write:' + workspace + ':' + entry.id;
  const text = JSON.stringify(entry);
  if (native) native.setItemSync(key, text);
  else localStorage.setItem(key, text);
  return () => remove(key);
}

export async function recoverEntries(store: Store, identity: DeviceSettings) {
  const prefix = 'field-write:' + identity.workspaceId + ':';
  const keys = native ? native.getAllKeysSync() : Object.keys(localStorage);
  const pending: { key: string; entry: LogEntry }[] = [];
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue;
    const raw = native ? native.getItemSync(key) : localStorage.getItem(key);
    if (!raw) continue;
    const entry = JSON.parse(raw);
    if (!entry?.blockId || !isValidLogEntry(entry, entry.blockId) || key !== prefix + entry.id ||
        entry.deviceId !== identity.deviceId || !(await store.getBlock(entry.blockId))) {
      throw new Error('An interrupted save could not be matched to this device and block.');
    }
    pending.push({ key, entry });
  }
  if (!pending.length) return;
  // A crash after commit can leave journal records behind. appendLog deduplicates by ID.
  pending.sort((a, b) => a.entry.createdAt.localeCompare(b.entry.createdAt));
  await store.appendLog(pending.map(item => item.entry));
  for (const item of pending) remove(item.key);
}
