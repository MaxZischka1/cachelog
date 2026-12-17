import { MemoryStore } from '../db/memoryStore';
import { restoreBackup, type BackupMaps } from './backup';
import { backupToCloud, CLOUD_BACKUP_INTERVAL, fetchCloudBackup, listCloudBackups, readCloudBackupState } from './cloudBackup';
import { syncField, type Media } from './fieldSync';
import { emptyPlan } from './plan';
import type { Block, LogEntry, PlanVersion } from './types';

const day = '2026-12-15';
const block: Block = { id: 'cedar', name: 'Cedar', createdAt: day, emergency: {}, pricesCents: { Pl: 18 }, layers: [] };
const plan: PlanVersion = { blockId: block.id, version: 1, publishedAt: day + 'T12:00:00Z', author: 'Jo',
  parentVersion: null, content: { ...emptyPlan(block.id, day), planters: [{ id: 'sam', name: 'Sam' }] } };
const tally: LogEntry = { type: 'tally', id: 'pay', blockId: block.id, day, author: 'Jo', deviceId: 'lost',
  createdAt: day + 'T18:00:00Z', planterId: 'sam', pieceId: 'a', trees: [{ species: 'Pl', count: 1200 }] };
const media: Media = { attach: async file => ({ file, missing: [] }), extract: async file => ({ block: file.block, dropped: [] }) };
const maps: BackupMaps = { unpack: async b => ({ block: b, dropped: [] }), repair: async () => null };

async function phone(deviceId: string, role: 'crew-boss' | 'planter' = 'crew-boss') {
  const db = new MemoryStore();
  await db.saveSettings({ deviceId, accountId: 'jo', userName: 'Jo', role, workspaceId: 'field',
    planterId: role === 'planter' ? 'jo' : undefined });
  return db;
}

/** A tiny server: keeps the latest copy per phone, as the database does. */
function server() {
  const copies = new Map<string, unknown>();
  const calls: string[] = [];
  const rpc = async <T,>(name: string, args: Record<string, unknown>): Promise<T> => {
    calls.push(name);
    if (name === 'save_phone_backup') {
      const file = JSON.parse(JSON.stringify(args.p_file));
      copies.set(file.from.deviceId, file);
      return { ok: true, savedAt: '2026-12-15T20:00:00Z' } as T;
    }
    if (name === 'list_phone_backups') return { backups: [...copies.entries()].map(([deviceId, f]) => ({
      deviceId, deviceName: 'Jo', savedAt: '2026-12-15T20:00:00Z', exportedAt: (f as { exportedAt: string }).exportedAt,
      blocks: 1, entries: 1, bytes: 10 })) } as T;
    if (name === 'fetch_phone_backup') {
      if (!copies.has(args.p_device as string)) throw new Error('Backup unavailable.');
      return copies.get(args.p_device as string) as T;
    }
    if (name === 'pull_counts') return { entries: [], cursor: 0 } as T;
    throw new Error('Unexpected request ' + name);
  };
  return { rpc, copies, calls };
}

test('a boss phone uploads when its records change, at most every ten minutes', async () => {
  const db = await phone('lost');
  await db.saveBlock(block);
  await db.appendLog([tally]);
  const { rpc, copies, calls } = server();
  expect(await backupToCloud(db, rpc, { now: 1000 })).toBe('saved');
  expect(copies.size).toBe(1);
  expect(await backupToCloud(db, rpc, { now: 2000 })).toBe('not-due');
  expect(await backupToCloud(db, rpc, { now: 1000 + CLOUD_BACKUP_INTERVAL })).toBe('unchanged');
  expect(calls.filter(c => c === 'save_phone_backup')).toHaveLength(1);
  await db.appendLog([{ ...tally, id: 'pay-2' }]);
  expect(await backupToCloud(db, rpc, { now: 1000 + CLOUD_BACKUP_INTERVAL + 1 })).toBe('not-due');
  expect(await backupToCloud(db, rpc, { now: 1000 + CLOUD_BACKUP_INTERVAL + 1, force: true })).toBe('saved');
  expect((await readCloudBackupState(db)).savedAt).toBe('2026-12-15T20:00:00Z');
  // A clock that moved backwards does not stop backups.
  await db.appendLog([{ ...tally, id: 'pay-3' }]);
  expect(await backupToCloud(db, rpc, { now: 5 })).toBe('saved');
});

test('planter phones and signed-out phones do not upload', async () => {
  const { rpc, calls } = server();
  expect(await backupToCloud(await phone('p', 'planter'), rpc)).toBe('not-boss');
  const offline = new MemoryStore();
  await offline.saveSettings({ deviceId: 'x', userName: 'Jo', role: 'crew-boss' });
  expect(await backupToCloud(offline, rpc)).toBe('not-boss');
  expect(calls).toEqual([]);
});

test('a failed upload is reported by sync and retried, and local records stay', async () => {
  const db = await phone('lost');
  await db.appendLog([tally]);
  let fail = true;
  const { rpc: good } = server();
  const rpc = async <T,>(name: string, args: Record<string, unknown>): Promise<T> => {
    if (name === 'save_phone_backup' && fail) throw new Error('offline');
    return good<T>(name, args);
  };
  expect((await syncField(db, rpc, media, () => {}, day)).errors).toEqual(['offline']);
  expect(await db.getLogEntry('pay')).toEqual(tally);
  fail = false;
  expect((await syncField(db, rpc, media, () => {}, day)).errors).toEqual([]);
});

test('a replacement phone gets the lost phone’s tallies back and keeps pulling crew counts', async () => {
  const lost = await phone('lost');
  await lost.saveBlock(block);
  await lost.addVersion(plan, false);
  await lost.appendLog([tally]);
  const { rpc, copies, calls } = server();
  await backupToCloud(lost, rpc);

  const replacement = await phone('new');
  // Its own first, empty backup does not touch the lost phone's copy.
  await backupToCloud(replacement, rpc);
  expect([...copies.keys()].sort()).toEqual(['lost', 'new']);
  const list = await listCloudBackups(rpc);
  expect(list.map(b => b.deviceId).sort()).toEqual(['lost', 'new']);

  const { file, damaged } = await fetchCloudBackup(rpc, 'lost');
  expect(damaged).toEqual([]);
  await restoreBackup(replacement, file, maps);
  expect(await replacement.getLogEntry('pay')).toEqual(tally);
  expect((await replacement.listVersions(block.id)).map(v => v.version)).toEqual([1]);

  calls.length = 0;
  await syncField(replacement, rpc, media, () => {}, day);
  expect(calls).toContain('pull_counts');
});

test('server answers that do not match are refused', async () => {
  const { rpc } = server();
  const lost = await phone('lost');
  await backupToCloud(lost, rpc);
  const swapped = async <T,>(name: string, args: Record<string, unknown>) =>
    rpc<T>(name, name === 'fetch_phone_backup' ? { p_device: 'lost' } : args);
  await expect(fetchCloudBackup(swapped, 'other')).rejects.toThrow('different phone');
  await expect(listCloudBackups(async <T,>() => ({ backups: [{ deviceId: '' }] }) as T)).rejects.toThrow('Cannot read');
  await expect(backupToCloud(await phone('x'), async <T,>() => ({ ok: false }) as T)).rejects.toThrow('did not confirm');
});
