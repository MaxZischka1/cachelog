import { MemoryStore } from '../db/memoryStore';
import { sampleBlock } from '../core/plan/testFixtures';
import { activeEntries, makeEntry, voidEntry } from '../core/tally';
import { recoverEntries, stageEntry } from './logRecovery';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: class {
    items = new Map<string, string>();
    getAllKeysSync() { return [...this.items.keys()]; }
    getItemSync(key: string) { return this.items.get(key); }
    setItemSync(key: string, value: string) { this.items.set(key, value); }
    removeItemSync(key: string) { this.items.delete(key); }
  },
}));

it('replays an interrupted undo once, keeping other workspaces separate and retrying a failed restart', async () => {
  const store = new MemoryStore();
  const block = sampleBlock();
  await store.saveBlock(block);
  const identity = { role: 'planter' as const, userName: 'Sam', workspaceId: 'crew', deviceId: 'device' };
  const ctx = { blockId: block.id, author: 'Sam', deviceId: 'device', day: '2026-12-17' };
  const bag = makeEntry('bagup', { planterId: 'sam', cacheId: 'c1', trees: [{ species: 'Sx', count: 247 }] }, ctx);
  const undo = voidEntry(bag, 'Correction', ctx);
  stageEntry('crew', bag);
  await store.appendLog([bag]);
  stageEntry('crew', undo);
  await recoverEntries(store, { ...identity, workspaceId: 'other' });
  expect(await store.listLog(block.id)).toEqual([bag]);
  jest.spyOn(store, 'appendLog').mockRejectedValueOnce(new Error('disk full'));
  await expect(recoverEntries(store, identity)).rejects.toThrow('disk full');
  await recoverEntries(store, identity);
  await recoverEntries(store, identity);
  const log = await store.listLog(block.id);
  expect(log).toHaveLength(2);
  expect(activeEntries(log)).toEqual([]);
});
