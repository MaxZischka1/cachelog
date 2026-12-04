import type { Store } from '../core/store';
import type { BagUpEntry, LogEntry, RadioBagReceipt, VoidEntry } from '../core/types';
import { bagAckFor, bagEntryFor, bagFrameFor, matchesBagAck, type BagAck, type BagFrame } from '../mesh/bagSync';

type RadioBagEntry = BagUpEntry | VoidEntry;

function isPlanterBagEntry(entry: LogEntry, planterId: string, find: (id: string) => LogEntry | undefined): entry is RadioBagEntry {
  let target = entry;
  const visited = new Set<string>();
  while (target.type === 'void') {
    if (visited.has(target.id)) return false;
    visited.add(target.id);
    const next = find(target.targetId);
    if (!next || next.blockId !== entry.blockId || next.day !== entry.day) return false;
    target = next;
  }
  return target.type === 'bagup' && target.planterId === planterId;
}

export function radioBagOutbox(log: LogEntry[], receipts: RadioBagReceipt[], blockId: string, planterId: string, deviceId: string) {
  const entries = new Map(log.map(entry => [entry.id, entry]));
  const confirmed = new Map(receipts
    .filter(row => row.blockId === blockId && row.planterId === planterId)
    .map(row => [row.entryId, row.digest]));
  const pending: BagFrame[] = [];
  let delivered = 0;
  let fileOnly = 0;
  for (const entry of log) {
    if (entry.blockId !== blockId || entry.deviceId !== deviceId ||
        !isPlanterBagEntry(entry, planterId, id => entries.get(id))) continue;
    try {
      const frame = bagFrameFor(entry, blockId, planterId);
      const ack = bagAckFor(frame);
      if (confirmed.get(entry.id) === ack.digest) delivered++;
      else pending.push(frame);
    } catch {
      fileOnly++;
    }
  }
  return { pending, delivered, fileOnly };
}

export async function recordRadioBagAck(store: Store, ack: BagAck, blockId: string, planterId: string, deviceId: string) {
  const log = await store.listLog(blockId);
  const entries = new Map(log.map(entry => [entry.id, entry]));
  const entry = entries.get(ack.entryId);
  if (!entry || entry.deviceId !== deviceId || !isPlanterBagEntry(entry, planterId, id => entries.get(id))) return false;
  if (!matchesBagAck(bagFrameFor(entry, blockId, planterId), ack)) return false;
  return store.saveRadioBagReceipt({ blockId, planterId, entryId: ack.entryId, digest: ack.digest });
}

export async function receiveRadioBag(
  store: Store, frame: BagFrame, blockId: string, planterId: string, isCurrent: () => boolean,
) {
  const entry = bagEntryFor(frame, blockId, planterId);
  if (!entry || !isCurrent()) return null;
  const ack = bagAckFor(frame);
  const matches = (stored: LogEntry | null) => {
    if (stored?.blockId !== blockId ||
        (stored.type !== 'void' && (stored.type !== 'bagup' || stored.planterId !== planterId))) return false;
    try {
      return matchesBagAck(bagFrameFor(stored, blockId, planterId), ack);
    } catch {
      return false;
    }
  };
  const existing = await store.getLogEntry(entry.id);
  if (existing && !matches(existing)) return null;

  if (entry.type === 'void') {
    const log = await store.listLog(blockId, entry.day);
    const entries = new Map(log.map(item => [item.id, item]));
    if (!isPlanterBagEntry(entry, planterId, id => entries.get(id))) return null;
  } else if (!existing) {
    // A lagging planter may still have bag-ups against a cache from an older publication.
    const versions = await store.listVersions(blockId);
    if (!versions.some(({ content }) => content.caches.some(cache => cache.id === entry.cacheId))) return null;
  }
  if (!isCurrent()) return null;
  if (!existing) await store.appendLog([entry]);
  // An AirDrop import may have used the ID during the write. Acknowledge only the stored content.
  if (!isCurrent() || !matches(await store.getLogEntry(entry.id))) return null;
  return { ack, added: !existing };
}

const BAG_RETRY_DELAYS_MS = [15000, 45000, 120000, 300000] as const;

export interface BagAttempt {
  tries: number;
  sentAt: number;
}

/** Give every update a first attempt, then retry old attempts only when their delay has elapsed. */
export function nextRadioBag(pending: readonly BagFrame[], attempts: Map<string, BagAttempt>, now: number) {
  const unsent = pending.find(frame => !attempts.has(frame.entry.id));
  if (unsent) return unsent;
  let earliest: BagFrame | undefined;
  let oldest = Infinity;
  for (const frame of pending) {
    const attempt = attempts.get(frame.entry.id);
    const delay = attempt && BAG_RETRY_DELAYS_MS[Math.min(attempt.tries, BAG_RETRY_DELAYS_MS.length) - 1];
    if (attempt && delay !== undefined && now >= attempt.sentAt + delay && attempt.sentAt < oldest) {
      earliest = frame;
      oldest = attempt.sentAt;
    }
  }
  return earliest;
}
