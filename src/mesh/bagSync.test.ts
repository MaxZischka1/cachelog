import type { BagUpEntry, VoidEntry } from '../core/types';
import { bagAckFor, bagEntryFor, bagFrameFor, decodeBagFrame, encodeBagFrame, matchesBagAck } from './bagSync';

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
const outgoing = (entry: BagUpEntry | VoidEntry) => bagFrameFor(entry, bag.blockId, bag.planterId);

it.each([bag, correction])('round-trips the original $type log entry from the authenticated context', entry => {
  const frame = outgoing(entry);
  const bytes = encodeBagFrame(frame);
  expect(bytes.length).toBeLessThanOrEqual(200);
  const decoded = decodeBagFrame(bytes);
  expect(decoded).toEqual(frame);
  if (!decoded || decoded.kind === 'bag-ack') throw new Error('Expected an entry');
  expect(bagEntryFor(decoded, bag.blockId, bag.planterId)).toEqual(entry);
  expect(bagEntryFor(decoded, bag.blockId, 'planter-2')).toBeNull();
  expect(bagEntryFor(decoded, 'west-block', bag.planterId)).toBeNull();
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
