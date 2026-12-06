import type { Store } from '../core/store';
import type { LogEntry, RadioBagReceipt, VoidEntry } from '../core/types';
import { bagAckFor, bagEntryFor, bagFrameFor, matchesBagAck, type BagAck, type BagFrame, type RadioLogEntry } from '../mesh/bagSync';

function voidTarget(entry: VoidEntry, find: (id: string) => LogEntry | undefined): LogEntry | undefined {
  let target: LogEntry = entry;
  const visited = new Set<string>();
  while (target.type === 'void') {
    if (visited.has(target.id)) return undefined;
    visited.add(target.id);
    const next = find(target.targetId);
    if (!next || next.blockId !== entry.blockId || next.day !== entry.day) return undefined;
    target = next;
  }
  return target;
}

function isRadioLogEntry(entry: LogEntry): entry is RadioLogEntry {
  return entry.type === 'bagup' || entry.type === 'void' || entry.type === 'pin' ||
    entry.type === 'pin-resolved' || entry.type === 'piece-status';
}

function isAllowedRadioLogEntry(
  entry: RadioLogEntry, planterId: string, find: (id: string) => LogEntry | undefined,
): boolean {
  switch (entry.type) {
    case 'bagup':
      return entry.planterId === planterId;
    case 'void': {
      const target = voidTarget(entry, find);
      return target?.type === 'bagup' && target.planterId === planterId;
    }
    case 'pin-resolved': {
      const target = find(entry.pinId);
      return entry.planterId === planterId && target?.type === 'pin' && target.blockId === entry.blockId;
    }
    case 'pin':
    case 'piece-status':
      return entry.planterId === planterId;
  }
}

export function radioBagOutbox(log: LogEntry[], receipts: RadioBagReceipt[], blockId: string, planterId: string, deviceId: string, formerDeviceIds: readonly string[] = []) {
  const own = (id: string) => id === deviceId || formerDeviceIds.includes(id);
  const entries = new Map(log.map(entry => [entry.id, entry]));
  const confirmed = new Map(receipts
    .filter(row => row.blockId === blockId && row.planterId === planterId)
    .map(row => [row.entryId, row.digest]));
  const pending: BagFrame[] = [];
  let delivered = 0;
  let fileOnly = 0;
  for (const entry of log) {
    if (entry.blockId !== blockId || !own(entry.deviceId) || !isRadioLogEntry(entry)) continue;
    if (!isAllowedRadioLogEntry(entry, planterId, id => entries.get(id))) {
      if ((entry.type === 'pin' || entry.type === 'pin-resolved' || entry.type === 'piece-status') &&
          (entry.planterId === undefined || entry.planterId === planterId)) fileOnly++;
      if (entry.type === 'void') {
        const target = voidTarget(entry, id => entries.get(id));
        if (target?.type === 'pin' || target?.type === 'pin-resolved' || target?.type === 'piece-status') fileOnly++;
      }
      continue;
    }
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

export async function recordRadioBagAck(store: Store, ack: BagAck, blockId: string, planterId: string, deviceId: string, formerDeviceIds: readonly string[] = []) {
  const log = await store.listLog(blockId);
  const entries = new Map(log.map(entry => [entry.id, entry]));
  const entry = entries.get(ack.entryId);
  if (!entry || !(entry.deviceId === deviceId || formerDeviceIds.includes(entry.deviceId)) || !isRadioLogEntry(entry) ||
      !isAllowedRadioLogEntry(entry, planterId, id => entries.get(id))) return false;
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
    if (stored?.blockId !== blockId || stored.type !== entry.type) return false;
    if (stored.type !== 'void' && (!('planterId' in stored) || stored.planterId !== planterId)) return false;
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
    if (!isAllowedRadioLogEntry(entry, planterId, id => entries.get(id))) return null;
  } else if (entry.type === 'pin-resolved') {
    const pin = await store.getLogEntry(entry.pinId);
    if (!isAllowedRadioLogEntry(entry, planterId, () => pin ?? undefined)) return null;
  } else if (!existing || entry.type === 'piece-status') {
    // A planter may still be working from an older publication.
    const versions = await store.listVersions(blockId);
    const knownCache = (id: string) => versions.some(({ content }) => content.caches.some(cache => cache.id === id));
    if (entry.type === 'bagup' && !knownCache(entry.cacheId)) return null;
    if (entry.type === 'pin' && (
      (entry.cacheId && !knownCache(entry.cacheId)) ||
      (entry.pieceId && !versions.some(({ content }) => content.pieces.some(piece => piece.id === entry.pieceId)))
    )) return null;
    if (entry.type === 'piece-status' && !versions.some(({ content }) =>
      content.pieces.some(piece => piece.id === entry.pieceId) &&
      content.assignments.some(item => item.planterId === planterId && item.pieceId === entry.pieceId),
    )) return null;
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
