import { MemoryStore } from '../db/memoryStore';
import { backupDue, FILE_BACKUP_KEY, REMINDER_KEY } from './backupReminder';
import { sampleBlock } from './plan/testFixtures';
import { makeEntry } from './tally';
import { backupToCloud } from './cloudBackup';

const now = Date.now();
const day = 86_400_000;
const settings = { accountId: 'p', deviceId: 'phone', userName: 'Sam', workspaceId: 'w' };

test('a confirmed backup covers prior work, while a reminder snooze expires', async () => {
  const store = new MemoryStore();
  await store.saveSettings({ ...settings, role: 'planter', planterId: 'p' });
  await store.saveBlock(sampleBlock());
  expect(await backupDue(store, now)).toBe(false);
  const entry = makeEntry('bagup', { planterId: 'p', cacheId: 'c1', trees: [{ species: 'Sx', count: 12 }] },
    { blockId: 'blk1', day: '2026-05-12', deviceId: 'phone', author: 'Sam' });
  await store.appendLog([{ ...entry, createdAt: new Date(now - 5000).toISOString() }]);
  expect(await backupDue(store, now)).toBe(true);
  await store.syncSet(REMINDER_KEY, String(now));
  expect(await backupDue(store, now)).toBe(false);
  expect(await backupDue(store, now + day)).toBe(true);
  await store.syncSet(FILE_BACKUP_KEY, String(now));
  expect(await backupDue(store, now + 2 * day)).toBe(false);
});

test('a confirmed boss cloud copy suppresses reminders until work changes', async () => {
  const store = new MemoryStore();
  await store.saveSettings({ ...settings, role: 'crew-boss' });
  await store.saveBlock({ ...sampleBlock(), createdAt: new Date(now - 5000).toISOString() });
  expect(await backupDue(store, now)).toBe(true);
  await backupToCloud(store, async <T>() => ({ ok: true }) as T, { now });
  expect(await backupDue(store, now + day)).toBe(false);
  await store.saveBlock({ ...sampleBlock(), id: 'next', createdAt: new Date(now + day).toISOString() });
  expect(await backupDue(store, now + day)).toBe(true);
});
