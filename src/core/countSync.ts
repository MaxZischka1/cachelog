import { isOwnEntry } from './backup';
import { deepEqual } from './plan/content';
import { signedPlanter } from './planterAccess';
import type { Store } from './store';
import { isValidLogEntry } from './tally/logFile';
import type { DeviceSettings, LogEntry } from './types';

type Rpc = <T>(name: string, args: Record<string, unknown>) => Promise<T>;
type Page = { entries: LogEntry[]; cursor: number };
const PAGE_SIZE = 100;
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();

function validCount(e: unknown, blockId: string): e is LogEntry {
  if (!isValidLogEntry(e, blockId) || !text(e.deviceId) || !text(e.author) ||
      !Number.isFinite(Date.parse(e.createdAt))) return false;
  switch (e.type) {
    case 'bagup':
      return text(e.planterId) && text(e.cacheId) && !!e.trees?.length &&
        e.trees.every(t => text(t.species) && Number.isSafeInteger(t.count) && t.count > 0);
    case 'plan-read':
      return text(e.planterId) && Number.isFinite(Date.parse(e.publishedAt));
    case 'void':
      return text(e.targetId) && e.id !== e.targetId && text(e.reason);
    default: return false;
  }
}

async function send(store: Store, rpc: Rpc, blockId: string, settings: DeviceSettings) {
  const id = signedPlanter(settings);
  if (!id) throw new Error('Sign in as the assigned planter to send counts.');
  const key = 'block:' + blockId + ':counts:sent';
  // An ID list tolerates late restores and devices whose clocks have moved backwards.
  const done = new Set<string>(JSON.parse(await store.syncGet(key) ?? '[]'));
  const own = (await store.listLog(blockId)).filter(e => isOwnEntry(e, settings));
  const originals = own.filter(e => e.type === 'bagup' && e.planterId === id);
  const bags = new Set(originals.map(e => e.id));
  const corrections = own.filter(e => e.type === 'void' && bags.has(e.targetId));
  const receipts = own.filter(e => e.type === 'plan-read' && e.planterId === id);
  // A receipt from a newer file can precede the online publication. Its rejection
  // must not roll back a bag-up or prevent a correction reaching the crew boss.
  const counts = [...originals, ...corrections].filter(e => !done.has(e.id));
  const reads = receipts.filter(e => !done.has(e.id));
  for (const pending of [counts, reads]) {
    for (let i = 0; i < pending.length; i += PAGE_SIZE) {
      const batch = pending.slice(i, i + PAGE_SIZE);
      if (!batch.every(e => validCount(e, blockId))) throw new Error('A saved tree count is invalid.');
      const response = await rpc<{ ok: boolean }>('send_counts', { p_block: blockId, p_entries: batch });
      if (response?.ok !== true) throw new Error('The server did not confirm the tree counts.');
      for (const e of batch) done.add(e.id);
      await store.syncSet(key, JSON.stringify([...done]));
    }
  }
  return counts.length + reads.length;
}

async function mergePage(store: Store, blockId: string, entries: LogEntry[]) {
  const fresh = new Map<string, LogEntry>();
  for (const e of entries) {
    if (!validCount(e, blockId)) throw new Error('Invalid crew count received.');
    const existing = fresh.get(e.id) ?? await store.getLogEntry(e.id);
    if (!existing) fresh.set(e.id, e);
    else if (!deepEqual(e, existing)) throw new Error('A crew count conflicts with a saved entry.');
  }
  const batch = [...fresh.values()];
  for (const e of batch) {
    if (e.type !== 'void') continue;
    const target = fresh.get(e.targetId) ?? await store.getLogEntry(e.targetId);
    if (target?.type !== 'bagup' || target.blockId !== blockId || target.day !== e.day) {
      throw new Error('A crew correction does not match a bag-up on this block and day.');
    }
  }
  // Confirm the originals first so a racing collision can never attach the
  // same page's void to a different bag-up.
  for (const group of [batch.filter(e => e.type !== 'void'), batch.filter(e => e.type === 'void')]) {
    if (!group.length) continue;
    await store.appendLog(group);
    // appendLog ignores duplicate IDs. A file or radio may have inserted one
    // between our initial read and this write. Only acknowledge identical data.
    for (const entry of group) {
      if (!deepEqual(await store.getLogEntry(entry.id), entry)) {
        throw new Error('A crew count conflicts with a saved entry.');
      }
    }
  }
  return batch.length;
}

/** Retry-safe across lost replies, interrupted writes, and manual file or radio deliveries. */
export async function syncCounts(store: Store, rpc: Rpc, blockId: string): Promise<{ sent: number; received: number }> {
  const settings = await store.getSettings();
  if (!settings?.accountId) throw new Error('Sign in to sync counts.');
  if (settings.role === 'planter') return { sent: await send(store, rpc, blockId, settings), received: 0 };
  if (settings.role !== 'crew-boss') throw new Error('Crew boss access is required.');
  const key = 'block:' + blockId + ':counts:cursor';
  let after = Number(await store.syncGet(key) ?? 0);
  let received = 0;
  for (;;) {
    const page = await rpc<Page>('pull_counts', { p_block: blockId, p_after: after });
    if (!Array.isArray(page?.entries) || page.entries.length > PAGE_SIZE ||
        !Number.isSafeInteger(page.cursor) || page.cursor < after ||
        (page.entries.length > 0 && page.cursor === after)) throw new Error('Invalid crew count page.');
    if (page.entries.length === 0) break;
    received += await mergePage(store, blockId, page.entries);
    after = page.cursor;
    await store.syncSet(key, String(after));
    if (page.entries.length < PAGE_SIZE) break;
  }
  return { sent: 0, received };
}
