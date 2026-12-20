import { MemoryStore } from '../db/memoryStore';
import type { Store } from './store';
import { findPreviousWorkspaces, isWorkspaceFile, LEGACY_DB, previousUpdatesFile } from './previousWorkspaces';
import { parseLogFile, serializeLogFile } from './tally/logFile';
import type { Block, BagUpEntry, DeviceSettings, LogEntry } from './types';

const OLD = 'a'.repeat(32) + '.db';
const NEW = 'b'.repeat(32) + '.db';
const OTHER = 'c'.repeat(32) + '.db';
const block = (id: string, name: string): Block => ({ id, name, pricesCents: {}, emergency: {}, layers: [], createdAt: '2026-06-01T00:00:00Z' });
const base = { blockId: 'b1', author: 'Sam', day: '2026-06-03', createdAt: '2026-06-03T18:00:00Z', deviceId: 'phone' };
const bag = (id: string, extra: Partial<BagUpEntry> = {}): BagUpEntry =>
  ({ ...base, type: 'bagup', id, planterId: 'sam', cacheId: 'c', trees: [{ species: 'P', count: 200 }], ...extra });
const planter: DeviceSettings = { accountId: 'sam', workspaceId: OLD, deviceId: 'phone', userName: 'Sam', role: 'planter', planterId: 'sam' };

async function file(settings: DeviceSettings | null, blocks: Block[], log: LogEntry[]) {
  const store = new MemoryStore();
  if (settings) await store.saveSettings(settings);
  for (const b of blocks) await store.saveBlock(b);
  await store.appendLog(log);
  return store;
}

function phone(files: Record<string, Store>) {
  const open = jest.fn(async (name: string) => {
    const store = files[name];
    if (!store) throw new Error('no such file');
    return store;
  });
  return { open, files: Object.keys(files) };
}

test('only the app record files are candidates', () => {
  expect(isWorkspaceFile(OLD)).toBe(true);
  expect(isWorkspaceFile(LEGACY_DB)).toBe(true);
  for (const name of [OLD + '-wal', OLD + '-shm', 'ExpoSQLiteStorage', 'A'.repeat(32) + '.db', 'notes.db']) {
    expect(isWorkspaceFile(name)).toBe(false);
  }
});

test('an earlier crew file of the same account is found with its own and unsent entries; nothing is written', async () => {
  const old = await file(planter, [block('b1', 'North'), block('b2', 'Empty')], [
    bag('mine-1'), bag('mine-2', { day: '2026-06-05' }),
    bag('someone-else', { planterId: 'jo', deviceId: 'jo-phone' }),
  ]);
  await old.syncSet('block:b1:enabled', 'yes');
  await old.syncSet('block:b1:counts:sent', JSON.stringify(['mine-1']));
  const current = await file({ ...planter, workspaceId: NEW }, [], [bag('new-crew')]);
  const before = JSON.stringify([await old.getSettings(), await old.listLog('b1'), await old.syncKeys('')]);
  const { open, files } = phone({ [OLD]: old, [NEW]: current, 'ExpoSQLiteStorage': new MemoryStore() });

  const scan = await findPreviousWorkspaces({ accountId: 'sam', currentFile: NEW, files, open });
  expect(scan).toEqual({ unreadable: 0, found: [{
    file: OLD, legacy: false, role: 'planter', userName: 'Sam', firstDay: '2026-06-03', lastDay: '2026-06-05',
    entries: 2, unsent: 1, blocks: [{ blockId: 'b1', name: 'North', entries: 2, unsent: 1 }],
  }] });
  // The current workspace and non-record files are never opened.
  expect(open.mock.calls.map(c => c[0])).toEqual([OLD]);
  expect(JSON.stringify([await old.getSettings(), await old.listLog('b1'), await old.syncKeys('')])).toBe(before);
});

test('another account on the same phone is never listed or exported', async () => {
  const theirs = await file({ ...planter, accountId: 'jo', planterId: 'jo', workspaceId: OTHER }, [block('b1', 'North')],
    [bag('jo-1', { planterId: 'jo' })]);
  const legacyClaimed = await file({ ...planter, accountId: 'jo', planterId: 'jo' }, [block('b1', 'North')], [bag('jo-2', { planterId: 'jo' })]);
  const { open, files } = phone({ [OTHER]: theirs, [LEGACY_DB]: legacyClaimed });
  expect(await findPreviousWorkspaces({ accountId: 'sam', currentFile: NEW, files, open })).toEqual({ found: [], unreadable: 0 });
  await expect(previousUpdatesFile(OTHER, theirs, 'sam', 'b1')).rejects.toThrow('another account');
  // A hashed file with no account in it is not claimable either; only the pilot file is.
  const anonymous = await file({ ...planter, accountId: undefined }, [block('b1', 'North')], [bag('x')]);
  expect((await findPreviousWorkspaces({ accountId: 'sam', currentFile: NEW, ...phone({ [OTHER]: anonymous }) })).found).toEqual([]);
  expect(await findPreviousWorkspaces({ accountId: '', currentFile: NEW, ...phone({ [OLD]: await file(planter, [], []) }) }))
    .toEqual({ found: [], unreadable: 0 });
});

test('the pre-account pilot file is listed with its entries, and an empty or unreadable file is not hidden as data', async () => {
  const pilot = await file({ deviceId: 'phone', userName: 'Sam', role: 'planter', planterId: 'roster-7' }, [block('b1', 'North')],
    [bag('p1', { planterId: 'roster-7' }), bag('p2', { planterId: 'roster-8' })]);
  const empty = await file(planter, [block('b1', 'North')], []);
  const { open, files } = phone({ [LEGACY_DB]: pilot, [OLD]: empty });
  const scan = await findPreviousWorkspaces({ accountId: 'sam', currentFile: NEW, files: [...files, OTHER], open });
  expect(scan.unreadable).toBe(1);
  expect(scan.found).toMatchObject([{ file: LEGACY_DB, legacy: true, entries: 1, unsent: 0, blocks: [{ entries: 1, unsent: null }] }]);
  const exported = await previousUpdatesFile(LEGACY_DB, pilot, 'sam', 'b1');
  expect(exported.file.entries.map(e => e.id)).toEqual(['p1']);
});

test('the export is an ordinary crew update file with the original ids and attribution, so a second import adds nothing', async () => {
  const entries = [bag('mine-1'), bag('theirs', { planterId: 'jo' }), { ...bag('read'), type: 'plan-read', version: 1, publishedAt: base.createdAt } as LogEntry];
  const old = await file(planter, [block('b1', 'North')], entries);
  const { file: log, blockName, userName } = await previousUpdatesFile(OLD, old, 'sam', 'b1');
  expect([blockName, userName, log.deviceId, log.author, log.blockId]).toEqual(['North', 'Sam', 'phone', 'Sam', 'b1']);
  const parsed = parseLogFile(serializeLogFile(log));
  expect(parsed.entries.map(e => e.id).sort()).toEqual(['mine-1', 'read']);
  expect(parsed.entries.find(e => e.id === 'mine-1')).toEqual(entries[0]);

  const oldBoss = await file({ ...planter, accountId: 'boss', role: 'crew-boss', planterId: undefined, deviceId: 'boss-phone' }, [block('b1', 'North')], []);
  await oldBoss.appendLog(parsed.entries);
  await oldBoss.appendLog(parsed.entries);
  expect((await oldBoss.listLog('b1')).map(e => e.id).sort()).toEqual(['mine-1', 'read']);
  await expect(previousUpdatesFile(OLD, old, 'sam', 'gone')).rejects.toThrow('no longer');
});
