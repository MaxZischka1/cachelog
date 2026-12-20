import { MemoryStore } from '../db/memoryStore';
import { signOutWarning, unsentWork } from './signOutCheck';
import type { Block, LogEntry, PlanVersion } from './types';
import { emptyPlan } from './plan';

const day = '2026-12-15';
const block = (id: string): Block => ({ id, name: id, createdAt: day, emergency: {}, pricesCents: { Pl: 18 }, layers: [] });
const bag = (id: string, blockId = 'cedar'): LogEntry => ({ type: 'bagup', id, blockId, day, author: 'Sam', deviceId: 'phone',
  createdAt: day + 'T18:00:00Z', planterId: 'sam', cacheId: 'c1', trees: [{ species: 'Pl', count: 300 }] });

async function planter() {
  const db = new MemoryStore();
  await db.saveSettings({ deviceId: 'phone', accountId: 'sam', userName: 'Sam', role: 'planter', workspaceId: 'field', planterId: 'sam' });
  return db;
}

test('a planter phone counts bag-ups on online blocks that have not reached the crew boss', async () => {
  const db = await planter();
  await db.saveBlock(block('cedar'));
  await db.saveBlock(block('file-only'));
  await db.appendLog([bag('a'), bag('b'), bag('c'), bag('f', 'file-only')]);
  await db.syncSet('block:cedar:enabled', 'yes');
  expect(await unsentWork(db)).toEqual({ entries: 3, plans: 0 });
  // Sent entries are remembered by ID.
  await db.syncSet('block:cedar:counts:sent', JSON.stringify(['a', 'b']));
  expect(await unsentWork(db)).toEqual({ entries: 1, plans: 0 });
});

test('a crew boss phone counts plans waiting to be published', async () => {
  const db = new MemoryStore();
  await db.saveSettings({ deviceId: 'boss', accountId: 'jo', userName: 'Jo', role: 'crew-boss', workspaceId: 'field' });
  await db.saveBlock(block('cedar'));
  const plan: PlanVersion = { blockId: 'cedar', version: 1, publishedAt: day + 'T12:00:00Z', author: 'Jo',
    parentVersion: null, content: { ...emptyPlan('cedar', day), planters: [{ id: 'sam', name: 'Sam' }] } };
  await db.addVersion(plan, false);
  expect(await unsentWork(db)).toEqual({ entries: 0, plans: 0 });
  await db.queuePlan('cedar', 1);
  expect(await unsentWork(db)).toEqual({ entries: 0, plans: 1 });
});

test('the warning says how much is unsent and that signing back in needs signal', () => {
  const some = signOutWarning({ entries: 3, plans: 0 });
  expect(some.title).toBe('Sign out with unsent work?');
  expect(some.message).toMatch(/^3 entries on this phone have not been sent yet\./);
  expect(some.message).toContain('signing back in needs signal');
  expect(signOutWarning({ entries: 1, plans: 0 }).message).toMatch(/^1 entry on this phone has not been sent yet\./);
  expect(signOutWarning({ entries: 2, plans: 1 }).message).toMatch(/^2 entries and 1 plan on this phone have not/);
  expect(signOutWarning({ entries: 0, plans: 2 }).message).toMatch(/^2 plans on this phone have not/);
});

test('with nothing unsent, or when the phone cannot be checked, it still says sign-in needs signal', () => {
  for (const w of [signOutWarning({ entries: 0, plans: 0 }), signOutWarning(null)]) {
    expect(w.title).toBe('Sign out?');
    expect(w.message).toMatch(/signing back in needs signal/i);
  }
});
