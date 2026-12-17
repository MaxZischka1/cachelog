import { MemoryStore } from '../db/memoryStore';
import { bagEntryFor, bagFrameFor, decodeBagFrame, encodeBagFrame } from '../mesh/bagSync';
import { queuedWork, syncCounts } from './countSync';
import type { BagUpEntry, LogEntry, VoidEntry } from './types';

const base = { blockId: 'block', author: 'Sam', day: '2026-12-10', createdAt: '2026-12-10T18:00:00Z', deviceId: 'phone' };
const bag: BagUpEntry = { ...base, type: 'bagup', id: 'bag', planterId: 'sam', cacheId: 'cache', trees: [{ species: 'P', count: 250 }] };
const correction: VoidEntry = { ...base, type: 'void', id: 'void', targetId: 'bag', reason: 'mistake' };
const read: LogEntry = { ...base, type: 'plan-read', id: 'read', version: 2, planterId: 'sam', publishedAt: base.createdAt };
const tally: LogEntry = { ...base, type: 'tally', id: 'pay', planterId: 'sam', pieceId: 'a', trees: bag.trees };
const hundred = Array.from({ length: 100 }, (_, i) => ({ ...bag, id: 'load-' + i }));
const block = base.blockId;
const cursor = 'block:block:counts:cursor';

async function phone(role: 'planter' | 'crew-boss', entries: LogEntry[] = []) {
  const db = new MemoryStore();
  const accountId = role === 'planter' ? 'sam' : 'boss';
  await db.saveSettings({ role, accountId, userName: 'Sam', deviceId: 'phone', planterId: role === 'planter' ? accountId : undefined });
  await db.appendLog(entries);
  return db;
}

const response = (value: unknown) => async <T,>() => value as T;

test('send only own counts, ordered corrections and receipts, never payroll or another identity', async () => {
  const db = await phone('planter', [
    correction, read, bag, tally, { ...bag, id: 'jo', planterId: 'jo' }, { ...bag, id: 'old', deviceId: 'unlinked' },
    { ...correction, id: 'pay-void', targetId: 'pay' }, { ...correction, id: 'jo-void', targetId: 'jo' },
  ]);
  const rpc = jest.fn().mockResolvedValue({ ok: true });
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 3, received: 0 });
  expect(rpc.mock.calls).toEqual([
    ['send_counts', { p_block: block, p_entries: [bag, correction] }],
    ['send_counts', { p_block: block, p_entries: [read] }],
  ]);
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 0, received: 0 });
  expect(rpc).toHaveBeenCalledTimes(2);
});

test('a lost response repeats only the unconfirmed batch, with the same IDs', async () => {
  const db = await phone('planter', [...hundred, bag]);
  const rpc = jest.fn().mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true });
  await expect(syncCounts(db, rpc, block)).rejects.toThrow('offline');
  expect(await syncCounts(db, rpc, block)).toMatchObject({ sent: 1 });
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[2]);
});

test('rejecting a file-only receipt leaves counts acknowledged and allows new corrections', async () => {
  const db = await phone('planter', [read, bag]);
  const rpc = jest.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
  await expect(syncCounts(db, rpc, block)).rejects.toThrow('confirm');
  await db.appendLog([correction]);
  expect(await syncCounts(db, rpc, block)).toMatchObject({ sent: 2 });
  expect(rpc.mock.calls[2][1].p_entries).toEqual([correction]);
  expect(rpc.mock.calls[3][1].p_entries).toEqual([read]);
});

test('a signed-in planter cannot upload under an alternate roster identity', async () => {
  const db = await phone('planter', [bag]);
  await db.saveSettings({ ...((await db.getSettings())!), planterId: 'jo' });
  await expect(syncCounts(db, response({ ok: true }), block)).rejects.toThrow('assigned planter');
});

test('pull resumes from server cursor after failure, including a correction on the following page', async () => {
  const db = await phone('crew-boss');
  const rpc = jest.fn().mockResolvedValueOnce({ entries: hundred, cursor: 302 }).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ entries: [{ ...correction, targetId: hundred[0].id }], cursor: 401 });
  await expect(syncCounts(db, rpc, block)).rejects.toThrow('offline');
  expect(await db.syncGet(cursor)).toBe('302');
  expect(await syncCounts(db, rpc, block)).toMatchObject({ received: 1 });
  expect(rpc.mock.calls[2]).toEqual(['pull_counts', { p_block: block, p_after: 302 }]);
  expect(await db.syncGet(cursor)).toBe('401');
});

test('round-tripped radio entries and an imported receipt do not count twice', async () => {
  const radio = [bag, correction].map(entry => {
    const frame = decodeBagFrame(encodeBagFrame(bagFrameFor(entry, block, 'sam')));
    if (!frame || frame.kind === 'bag-ack') throw new Error('Invalid test frame');
    return bagEntryFor(frame, block, 'sam')!;
  });
  const db = await phone('crew-boss', [...radio, read]);
  expect(await syncCounts(db, response({ entries: [bag, correction, read], cursor: 9 }), block)).toEqual({ sent: 0, received: 0 });
  expect(await db.listLog(block)).toHaveLength(3);
  expect(await db.syncGet(cursor)).toBe('9');
});

test('a write interruption before saving the cursor replays safely', async () => {
  const db = await phone('crew-boss');
  const rpc = response({ entries: [bag, correction], cursor: 21 });
  jest.spyOn(db, 'syncSet').mockRejectedValueOnce(new Error('full'));
  await expect(syncCounts(db, rpc, block)).rejects.toThrow('full');
  expect(await syncCounts(db, rpc, block)).toMatchObject({ received: 0 });
  expect(await db.listLog(block)).toHaveLength(2);
  expect(await db.syncGet(cursor)).toBe('21');
});

test.each([
  { entries: [bag], cursor: 0 },
  { entries: [bag, tally], cursor: 1 },
  { entries: [bag, { ...bag, cacheId: 'conflict' }], cursor: 1 },
  { entries: [bag, { ...correction, targetId: 'pay' }], cursor: 1 },
  { entries: [bag, { ...correction, day: '2026-12-11' }], cursor: 1 },
  { entries: [{ ...bag, blockId: 'different' }], cursor: 1 },
])('reject an invalid page without committing its cursor or rows %#', async page => {
  const db = await phone('crew-boss', [tally]);
  await expect(syncCounts(db, response(page), block)).rejects.toThrow();
  expect(await db.syncGet(cursor)).toBeNull();
  expect(await db.listLog(block)).toEqual([tally]);
});

test('a racing file import with a conflicting ID cannot silently advance the cursor', async () => {
  const db = await phone('crew-boss');
  const append = db.appendLog.bind(db);
  jest.spyOn(db, 'appendLog').mockImplementationOnce(async entries => {
    await append([{ ...bag, planterId: 'another' }]);
    await append(entries);
  });
  await expect(syncCounts(db, response({ entries: [bag, correction], cursor: 2 }), block)).rejects.toThrow('conflicts');
  expect(await db.syncGet(cursor)).toBeNull();
  expect(await db.getLogEntry('void')).toBeNull();
  expect(await db.getLogEntry('bag')).toMatchObject({ planterId: 'another' });
});

const pin: LogEntry = { ...base, type: 'pin', id: 'pin', planterId: 'sam', kind: 'cache-low', position: [-115.2, 54.1], note: 'Half a box', cacheId: 'cache' };
const fixed: LogEntry = { ...base, type: 'pin-resolved', id: 'fixed', planterId: 'sam', pinId: 'pin' };
const status: LogEntry = { ...base, type: 'piece-status', id: 'status', planterId: 'sam', pieceId: 'a', status: 'in-progress' };
const deleted: VoidEntry = { ...base, day: '2026-12-11', type: 'void', id: 'deleted', targetId: 'pin', reason: 'Deleted' };

test('planter pins, resolutions and piece status go online after the counts', async () => {
  const db = await phone('planter', [
    pin, fixed, status, deleted, bag,
    { ...pin, id: 'jo-pin', planterId: 'jo' }, { ...pin, id: 'boss-pin', planterId: undefined },
    { ...deleted, id: 'jo-void', targetId: 'jo-pin' },
  ]);
  const rpc = jest.fn().mockResolvedValue({ ok: true });
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 5, received: 0 });
  expect(rpc.mock.calls).toEqual([
    ['send_counts', { p_block: block, p_entries: [bag] }],
    ['send_counts', { p_block: block, p_entries: [pin, fixed, status, deleted] }],
  ]);
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 0, received: 0 });
});

test('a server without pin support never holds back tree counts', async () => {
  const db = await phone('planter', [bag, pin]);
  const rpc = jest.fn().mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error('Invalid crew entry.')).mockResolvedValue({ ok: true });
  await expect(syncCounts(db, rpc, block)).rejects.toThrow('Invalid crew entry.');
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 1, received: 0 });
  expect(rpc.mock.calls[2][1].p_entries).toEqual([pin]);
});

test('a crew boss receives planter pins, piece status and a pin deleted on a later day', async () => {
  const db = await phone('crew-boss');
  const rpc = jest.fn().mockResolvedValueOnce({ entries: [pin, fixed, status, deleted], cursor: 4 });
  expect(await syncCounts(db, rpc, block)).toEqual({ sent: 0, received: 4 });
  expect((await db.listLog(block)).map(e => e.id).sort()).toEqual(['deleted', 'fixed', 'pin', 'status']);
});

test('a crew boss rejects a late correction of a bag-up and a pin with a bad status', async () => {
  const late = { ...correction, day: '2026-12-11' };
  await expect(syncCounts(await phone('crew-boss'), response({ entries: [bag, late], cursor: 2 }), block))
    .rejects.toThrow('does not match');
  await expect(syncCounts(await phone('crew-boss'), response({ entries: [{ ...status, status: 'half' }], cursor: 1 }), block))
    .rejects.toThrow('Invalid crew count');
});

test('sign-out checks every online block and ignores file-only or already uploaded entries', async () => {
  const db = await phone('planter', [bag, correction, read, tally]);
  await db.saveBlock({ id: block, name: 'West', pricesCents: {}, emergency: {}, layers: [], createdAt: base.createdAt });
  expect(await queuedWork(db)).toBeNull();
  await db.syncSet('block:block:enabled', 'yes');
  expect(await queuedWork(db)).toBe('3 field updates');
  await syncCounts(db, response({ ok: true }), block);
  expect(await queuedWork(db)).toBeNull();
});
