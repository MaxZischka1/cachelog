import { MemoryStore } from '../db/memoryStore';
import type { BagUpEntry, PlanVersion, VoidEntry } from '../core/types';
import { bagAckFor, bagFrameFor } from '../mesh/bagSync';
import { nextRadioBag, radioBagOutbox, receiveRadioBag, recordRadioBagAck } from './radioBagLog';

const bag: BagUpEntry = {
  type: 'bagup', id: 'entry', blockId: 'block', planterId: 'planter', cacheId: 'cache',
  day: '2026-11-26', createdAt: '2026-11-26T12:00:00.000Z', deviceId: 'device', author: 'Jess',
  trees: [{ species: 'Pl', count: 150 }],
};
const correction: VoidEntry = {
  type: 'void', id: 'correction', targetId: bag.id, reason: 'Wrong count', blockId: bag.blockId,
  day: bag.day, createdAt: bag.createdAt, deviceId: bag.deviceId, author: bag.author,
};
const frame = bagFrameFor(bag, bag.blockId, bag.planterId);
const voidFrame = bagFrameFor(correction, bag.blockId, bag.planterId);
const publication: PlanVersion = {
  blockId: bag.blockId, version: 1, parentVersion: null, publishedAt: bag.createdAt, author: 'Boss',
  content: {
    blockId: bag.blockId, day: bag.day, planters: [{ id: bag.planterId, name: bag.author }],
    caches: [{ id: bag.cacheId, name: 'Cache', position: [-122, 54], trees: [] }],
    pieces: [], assignments: [], hazards: [],
  },
};

const record = (store: MemoryStore, incoming = frame, planter = bag.planterId) =>
  receiveRadioBag(store, incoming, bag.blockId, planter, () => true);

test('stores original entries and acknowledges replays after the log is saved', async () => {
  const store = new MemoryStore();
  await store.addVersion(publication);
  expect(await record(store, voidFrame)).toBeNull();
  expect(await record(store, frame, 'other-planter')).toBeNull();
  expect(await record(store)).toEqual({ ack: bagAckFor(frame), added: true });
  expect(await record(store, voidFrame)).toEqual({ ack: bagAckFor(voidFrame), added: true });
  expect(await record(store)).toEqual({ ack: bagAckFor(frame), added: false });
  expect(await record(store, voidFrame)).toEqual({ ack: bagAckFor(voidFrame), added: false });
  expect(await store.listLog(bag.blockId)).toEqual([bag, correction]);
});

test('matches a prior file import and refuses to acknowledge an ID collision', async () => {
  const store = new MemoryStore();
  await store.appendLog([bag]);
  const conflicting = bagFrameFor({ ...bag, trees: [{ species: 'Pl', count: 999 }] }, bag.blockId, bag.planterId);
  expect(await record(store, conflicting)).toBeNull();
  expect(await record(store)).toEqual({ ack: bagAckFor(frame), added: false });
  expect(await store.listLog(bag.blockId)).toEqual([bag]);
});

test('uses only matching durable receipts and keeps oversize entries available for file transfer', async () => {
  const store = new MemoryStore();
  const longReason = { ...correction, reason: 'x'.repeat(400) };
  const other = { ...bag, id: 'other', planterId: 'other-planter' };
  await store.appendLog([bag, longReason, other]);
  const saveAck = (ack = bagAckFor(frame)) => recordRadioBagAck(store, ack, bag.blockId, bag.planterId, bag.deviceId);
  expect(await saveAck({ ...bagAckFor(frame), digest: '0'.repeat(16) })).toBe(false);
  expect(await saveAck()).toBe(true);
  expect(await saveAck()).toBe(false);
  expect(radioBagOutbox(
    await store.listLog(bag.blockId), await store.listRadioBagReceipts(bag.blockId, bag.planterId),
    bag.blockId, bag.planterId, bag.deviceId,
  )).toEqual({ pending: [], delivered: 1, fileOnly: 1 });
  await store.deleteBlock(bag.blockId);
  expect(await store.listRadioBagReceipts(bag.blockId, bag.planterId)).toEqual([]);
  expect(await saveAck()).toBe(false);
});

test('gives later entries their turn, spaces retries, and keeps retrying after a long outage', () => {
  const attempts = new Map([[bag.id, { tries: 1, sentAt: 0 }]]);
  expect(nextRadioBag([frame, voidFrame], attempts, 16000)).toBe(voidFrame);
  attempts.set(correction.id, { tries: 1, sentAt: 16000 });
  expect(nextRadioBag([frame, voidFrame], attempts, 16001)).toBe(frame);
  attempts.set(bag.id, { tries: 2, sentAt: 16001 });
  expect(nextRadioBag([frame, voidFrame], attempts, 30000)).toBeUndefined();
  expect(nextRadioBag([frame, voidFrame], attempts, 31000)).toBe(voidFrame);
  attempts.set(bag.id, { tries: 4, sentAt: 16001 });
  attempts.set(correction.id, { tries: 4, sentAt: 16000 });
  expect(nextRadioBag([frame, voidFrame], attempts, 315999)).toBeUndefined();
  expect(nextRadioBag([frame, voidFrame], attempts, 316000)).toBe(voidFrame);
  attempts.clear();
  expect(nextRadioBag([frame, voidFrame], attempts, 9999999)).toBe(frame);
});
