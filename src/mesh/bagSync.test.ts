import type { BagUpEntry, VoidEntry } from '../core/types';
import { bagAckFor, bagEntryFor, bagFrameFor, decodeBagFrame, encodeBagFrame, matchesBagAck, type RadioLogEntry } from './bagSync';

const bag: BagUpEntry = {
  type: 'bagup', id: 'L5PU4xmXpGV4dAef', blockId: 'north-block', planterId: 'planter-1',
  day: '2026-06-10', createdAt: '2026-06-11T04:32:51.112Z', deviceId: 'M3-CkVDrdzRbAfFy',
  author: 'Élodie Chen', cacheId: 'KGpP5Z0M9ARdjL32',
  trees: [{ species: 'Sx', count: 152 }, { species: 'Fd', count: 13 }],
};
const correction: VoidEntry = {
  type: 'void', id: 'MmJ0Ww8CA9bZCxOQ', blockId: bag.blockId, day: bag.day,
  createdAt: '2026-06-11T04:34:18.006Z', deviceId: bag.deviceId, author: bag.author,
  targetId: bag.id, reason: 'Wrong cache picked',
};
const outgoing = (entry: RadioLogEntry) => bagFrameFor(entry, bag.blockId, bag.planterId);

const context = {
  blockId: bag.blockId, planterId: bag.planterId, day: bag.day,
  createdAt: bag.createdAt, deviceId: bag.deviceId, author: bag.author,
};
const pin: RadioLogEntry = {
  ...context, type: 'pin', id: 'yu4maV6EcXSLKpid', kind: 'hazard', position: [-124.353654321, 49.987654321],
  cacheId: bag.cacheId, pieceId: 'EJkL7CsA8uW4HG2-', note: 'Wasps',
};
const barePin: RadioLogEntry = { ...context, type: 'pin', id: 'pin-2', kind: 'note', position: [-123.1, 48.1] };
const resolution: RadioLogEntry = { ...context, type: 'pin-resolved', id: 'pin-3', pinId: pin.id, note: '' };
const pieceStatus: RadioLogEntry = {
  ...context, type: 'piece-status', id: 'status-1', pieceId: 'EJkL7CsA8uW4HG2-', status: 'in-progress',
};

it.each([bag, correction, pin, barePin, resolution, pieceStatus])('round-trips the original $type log entry from the authenticated context', entry => {
  const frame = outgoing(entry);
  const bytes = encodeBagFrame(frame);
  expect(bytes.length).toBeLessThanOrEqual(200);
  const decoded = decodeBagFrame(bytes);
  expect(decoded).toEqual(frame);
  if (!decoded || decoded.kind === 'bag-ack') throw new Error('Expected an entry');
  expect(bagEntryFor(decoded, bag.blockId, bag.planterId)).toEqual(entry);
  expect(bagEntryFor(decoded, bag.blockId, 'planter-2')).toBeNull();
  expect(bagEntryFor(decoded, 'west-block', bag.planterId)).toBeNull();
  expect(matchesBagAck(frame, bagAckFor(frame))).toBe(true);
});

it('validates the new entry kinds, coordinates, optional IDs and planter stamp', () => {
  expect(() => encodeBagFrame(outgoing({ ...pin, position: [181, 49] }))).toThrow('Invalid radio log entry');
  expect(() => encodeBagFrame(outgoing({ ...pin, cacheId: '' }))).toThrow('Invalid radio log entry');
  expect(() => encodeBagFrame(outgoing({ ...resolution, pinId: resolution.id }))).toThrow('Invalid radio log entry');
  expect(() => outgoing({ ...pin, planterId: undefined })).toThrow('another block or planter');
  expect(() => outgoing({ ...pieceStatus, planterId: 'planter-2' })).toThrow('another block or planter');
  expect(() => encodeBagFrame(outgoing({ ...pin, note: 'é'.repeat(100) }))).toThrow('exceeds 200 bytes');
});

it('keeps the existing bag-up, void and acknowledgement payloads', () => {
  const asWire = (frame: Parameters<typeof encodeBagFrame>[0]) =>
    JSON.parse(new TextDecoder().decode(encodeBagFrame(frame)));
  const details = (entry: BagUpEntry | VoidEntry) =>
    [outgoing(entry).scope, entry.id, entry.day, entry.createdAt, entry.deviceId, entry.author];
  expect(asWire(outgoing(bag))).toEqual(['CB1', 'b', ...details(bag), bag.cacheId, [['Sx', 152], ['Fd', 13]]]);
  expect(asWire(outgoing(correction))).toEqual(['CB1', 'v', ...details(correction), bag.id, correction.reason]);
  const ack = bagAckFor(outgoing(bag));
  expect(asWire(ack)).toEqual(['CB1', 'a', ack.scope, bag.id, ack.digest]);
});

it('matches persisted acknowledgements to the entry identity, content and scope', () => {
  const original = outgoing(bag);
  const ack = bagAckFor(original);
  expect(decodeBagFrame(encodeBagFrame(ack))).toEqual(ack);
  expect(matchesBagAck(original, ack)).toBe(true);
  expect(matchesBagAck(outgoing({ ...bag, trees: [{ species: 'Sx', count: 153 }] }), ack)).toBe(false);
  expect(matchesBagAck(original, bagAckFor(outgoing(correction)))).toBe(false);
  expect(matchesBagAck(original, { ...ack, scope: '1234567890abcdef' })).toBe(false);
});

it('enforces the packet limit in actual UTF-8 bytes, including multibyte reasons', () => {
  const starting = outgoing({ ...correction, reason: 'é' });
  const fill = 200 - encodeBagFrame(starting).length;
  const frame = outgoing({ ...correction, reason: 'é' + 'a'.repeat(fill) });
  expect(encodeBagFrame(frame)).toHaveLength(200);
  expect(decodeBagFrame(encodeBagFrame(frame))).toEqual(frame);
  const over = outgoing({ ...correction, reason: 'é'.repeat(2) + 'a'.repeat(fill - 1) });
  expect(() => encodeBagFrame(over)).toThrow('exceeds 200 bytes');
  expect(matchesBagAck(over, bagAckFor(frame))).toBe(false);
  expect(decodeBagFrame(new Uint8Array(201))).toBeNull();
});

it('rejects malformed counts, noncanonical packets and attempts to send for another planter', () => {
  const frame = outgoing(bag);
  const json = new TextDecoder().decode(encodeBagFrame(frame));
  const parse = (input: string) => decodeBagFrame(new TextEncoder().encode(input));
  expect(parse(json.replace('152', '152.5'))).toBeNull();
  expect(parse(json.replace('152', '-1'))).toBeNull();
  expect(parse(json.replace('152', '1e2'))).toBeNull();
  expect(parse(json.replace('152', '"152"'))).toBeNull();
  expect(parse(' ' + json)).toBeNull();
  expect(() => bagFrameFor(bag, bag.blockId, 'planter-2')).toThrow('another block or planter');
});
