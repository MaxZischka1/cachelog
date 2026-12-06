import { MemoryStore } from '../db/memoryStore';
import type { BagUpEntry, Piece, PieceStatusEntry, PinEntry, PinResolvedEntry, PlanVersion, VoidEntry } from '../core/types';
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

test('stores attributed crew pins and resolves a known pin from a later day', async () => {
  const store = new MemoryStore();
  await store.addVersion(publication);
  const pin: PinEntry = {
    type: 'pin', id: 'pin', blockId: bag.blockId, planterId: bag.planterId,
    deviceId: bag.deviceId, author: bag.author, day: bag.day, createdAt: bag.createdAt,
    kind: 'hazard', position: [-122, 54], note: 'Wasps',
  };
  const resolution: PinResolvedEntry = {
    type: 'pin-resolved', id: 'resolved', pinId: pin.id, blockId: bag.blockId, planterId: 'another',
    deviceId: 'second-device', author: 'Pat', day: '2026-11-27', createdAt: '2026-11-27T12:00:00.000Z',
  };
  const pinFrame = bagFrameFor(pin, bag.blockId, bag.planterId);
  const resolutionFrame = bagFrameFor(resolution, bag.blockId, 'another');
  expect(await record(store, resolutionFrame, 'another')).toBeNull();
  expect(await record(store, pinFrame)).toEqual({ ack: bagAckFor(pinFrame), added: true });
  expect(await record(store, resolutionFrame, 'another')).toEqual({ ack: bagAckFor(resolutionFrame), added: true });
  expect(await store.listLog(bag.blockId)).toEqual([pin, resolution]);
  const pinVoid = bagFrameFor({ ...correction, targetId: pin.id }, bag.blockId, 'another');
  expect(await record(store, pinVoid, 'another')).toBeNull();
});

test('requires a real piece and a recorded assignment to the authenticated planter', async () => {
  const store = new MemoryStore();
  const piece: Piece = { id: 'piece', name: 'Piece A', polygon: [[-122, 54], [-123, 54], [-123, 53]] };
  await store.addVersion({
    ...publication,
    content: {
      ...publication.content, pieces: [piece], assignments: [{ planterId: bag.planterId, pieceId: piece.id }],
    },
  });
  const update: PieceStatusEntry = {
    type: 'piece-status', id: 'piece-update', blockId: bag.blockId, planterId: bag.planterId,
    deviceId: bag.deviceId, author: bag.author, day: bag.day, createdAt: bag.createdAt,
    pieceId: piece.id, status: 'complete',
  };
  const updateFrame = bagFrameFor(update, bag.blockId, bag.planterId);
  const otherFrame = bagFrameFor({ ...update, planterId: 'another' }, bag.blockId, 'another');
  const unknownFrame = bagFrameFor({ ...update, pieceId: 'unknown-piece' }, bag.blockId, bag.planterId);
  expect(await record(store, otherFrame, 'another')).toBeNull();
  expect(await record(store, unknownFrame)).toBeNull();
  expect(await record(store, updateFrame)).toEqual({ ack: bagAckFor(updateFrame), added: true });
  expect(await store.listLog(bag.blockId)).toEqual([update]);
});

test('offers legacy unassigned entries and unsupported pin voids as file-only', () => {
  const pin: PinEntry = {
    type: 'pin', id: 'legacy-pin', blockId: bag.blockId, deviceId: bag.deviceId, author: bag.author,
    day: bag.day, createdAt: bag.createdAt, kind: 'note', position: [-122, 54],
  };
  const pinVoid = { ...correction, targetId: pin.id };
  const otherPin = { ...pin, id: 'another-pin', planterId: 'another' };
  expect(radioBagOutbox([pin, pinVoid, otherPin], [], bag.blockId, bag.planterId, bag.deviceId))
    .toEqual({ pending: [], delivered: 0, fileOnly: 2 });
});

test('radio outbox includes restored bag-ups from a former phone of this planter only', () => {
  const old = { ...bag, id: 'old-entry', deviceId: 'old-phone' };
  const log = [bag, old];
  expect(radioBagOutbox(log, [], bag.blockId, bag.planterId, bag.deviceId).pending).toHaveLength(1);
  expect(radioBagOutbox(log, [], bag.blockId, bag.planterId, bag.deviceId, ['old-phone']).pending.map(f => f.entry.id).sort()).toEqual(['entry', 'old-entry']);
  // An old-phone entry for a different planter never goes out as this planter's.
  const other = { ...old, id: 'other-entry', planterId: 'someone-else' };
  expect(radioBagOutbox([other], [], bag.blockId, bag.planterId, bag.deviceId, ['old-phone']).pending).toHaveLength(0);
});

test('acknowledgements for a former phone entry are recorded', async () => {
  const store = new MemoryStore();
  const old = { ...bag, id: 'old-entry', deviceId: 'old-phone' };
  await store.appendLog([old]);
  const ack = bagAckFor(bagFrameFor(old, bag.blockId, bag.planterId));
  expect(await recordRadioBagAck(store, ack, bag.blockId, bag.planterId, bag.deviceId)).toBe(false);
  expect(await recordRadioBagAck(store, ack, bag.blockId, bag.planterId, bag.deviceId, ['old-phone'])).toBe(true);
});
