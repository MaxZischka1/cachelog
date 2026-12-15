import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import type { BagUpEntry, PieceStatus, PieceStatusEntry, PinEntry, PinKind, PinResolvedEntry, SpeciesCount, VoidEntry } from '../core/types';

type BagUpFrame = { kind: 'bagup'; scope: string; entry: Omit<BagUpEntry, 'blockId' | 'planterId'> };
type ScopedEntryFrame<Kind, Entry> = { kind: Kind; scope: string; entry: Omit<Entry, 'blockId' | 'planterId'> };
export type BagFrame = BagUpFrame
  | ScopedEntryFrame<'bag-void', VoidEntry>
  | ScopedEntryFrame<'pin', PinEntry>
  | ScopedEntryFrame<'pin-resolved', PinResolvedEntry>
  | ScopedEntryFrame<'piece-status', PieceStatusEntry>;
export type RadioLogEntry = BagUpEntry | VoidEntry | PinEntry | PinResolvedEntry | PieceStatusEntry;
export type BagAck = { kind: 'bag-ack'; scope: string; entryId: string; digest: string };
export type BagSyncFrame = BagFrame | BagAck;

const VERSION = 'CB1';
const MAX_BYTES = 200;
const token = /^[a-f0-9]{16}$/;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const pinKinds = new Set<PinKind>(['hazard', 'cache-low', 'need-trees', 'unplantable', 'access', 'done', 'question', 'note']);
const pieceStatuses = new Set<PieceStatus>(['not-started', 'in-progress', 'complete']);

function jsonBytes(parts: unknown[]): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(parts));
}

function shortDigest(bytes: Uint8Array): string {
  return bytesToHex(sha256(bytes).slice(0, 8));
}

/** The scope binds a frame to the block and planter assigned to the authenticated peer. */
export function bagScopeFor(blockId: string, planterId: string): string {
  if (!isText(blockId) || !isText(planterId)) throw new Error('Invalid radio update block or planter');
  return shortDigest(jsonBytes([VERSION, blockId, planterId]));
}

function validCounts(value: unknown): value is SpeciesCount[] {
  return Array.isArray(value) && value.length > 0 && [...value].every(tree =>
    tree && isText(tree.species) && Number.isSafeInteger(tree.count) && tree.count > 0,
  );
}

function validPosition(value: unknown): value is PinEntry['position'] {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [longitude, latitude] = value;
  return typeof longitude === 'number' && Math.abs(longitude) <= 180 &&
    typeof latitude === 'number' && Math.abs(latitude) <= 90;
}

function frameParts(frame: BagSyncFrame): unknown[] {
  if (typeof frame.scope !== 'string' || !token.test(frame.scope)) throw new Error('Invalid radio update scope');
  if (frame.kind === 'bag-ack') {
    if (!isText(frame.entryId) || typeof frame.digest !== 'string' || !token.test(frame.digest)) {
      throw new Error('Invalid radio update acknowledgement');
    }
    return [VERSION, 'a', frame.scope, frame.entryId, frame.digest];
  }

  const { id, day, createdAt, deviceId, author } = frame.entry;
  if (![id, day, createdAt, deviceId, author].every(isText) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(createdAt))) {
    throw new Error('Invalid radio log details');
  }

  const details = [frame.scope, id, day, createdAt, deviceId, author];
  if (frame.kind === 'bagup' && frame.entry.type === 'bagup' &&
      isText(frame.entry.cacheId) && validCounts(frame.entry.trees)) {
    return [VERSION, 'b', ...details, frame.entry.cacheId, frame.entry.trees.map(tree => [tree.species, tree.count])];
  }
  if (frame.kind === 'bag-void' && frame.entry.type === 'void' &&
      isText(frame.entry.targetId) && frame.entry.targetId !== id && isText(frame.entry.reason)) {
    return [VERSION, 'v', ...details, frame.entry.targetId, frame.entry.reason];
  }
  // Compact timestamps on the new frame kinds while retaining older frames byte for byte.
  const timestamp = Date.parse(createdAt);
  const compact = [frame.scope, id, day, new Date(timestamp).toISOString() === createdAt ? timestamp : createdAt, deviceId, author];
  if (frame.kind === 'pin' && frame.entry.type === 'pin') {
    const { kind, position, note, cacheId, pieceId } = frame.entry;
    if (pinKinds.has(kind) && validPosition(position) &&
        (note === undefined || typeof note === 'string') &&
        (cacheId === undefined || isText(cacheId)) && (pieceId === undefined || isText(pieceId))) {
      return [VERSION, 'p', ...compact, kind, position, note ?? null, cacheId ?? null, pieceId ?? null];
    }
  }
  if (frame.kind === 'pin-resolved' && frame.entry.type === 'pin-resolved') {
    const { pinId, note } = frame.entry;
    if (isText(pinId) && pinId !== id && (note === undefined || typeof note === 'string')) {
      return [VERSION, 'r', ...compact, pinId, note ?? null];
    }
  }
  if (frame.kind === 'piece-status' && frame.entry.type === 'piece-status' &&
      isText(frame.entry.pieceId) && pieceStatuses.has(frame.entry.status)) {
    return [VERSION, 's', ...compact, frame.entry.pieceId, frame.entry.status];
  }
  throw new Error('Invalid radio log entry');
}

export function encodeBagFrame(frame: BagSyncFrame): Uint8Array {
  const bytes = jsonBytes(frameParts(frame));
  if (bytes.length > MAX_BYTES) throw new Error('Radio update exceeds 200 bytes. Share it in a crew update file.');
  return bytes;
}

export function decodeBagFrame(input: Uint8Array): BagSyncFrame | null {
  if (input.length > MAX_BYTES) return null;
  try {
    const wire: unknown = JSON.parse(new TextDecoder().decode(input));
    if (!Array.isArray(wire) || wire[0] !== VERSION) return null;
    const [, kind, scope, id, day, createdAt, deviceId, author, reference, value, note, cacheId, pieceId] = wire;
    const time = typeof createdAt === 'number' && (kind === 'p' || kind === 'r' || kind === 's')
      ? new Date(createdAt).toISOString()
      : createdAt;
    const details = { id, day, createdAt: time, deviceId, author };
    let frame: BagSyncFrame;
    if (kind === 'a' && wire.length === 5) {
      frame = { kind: 'bag-ack', scope, entryId: id, digest: day };
    } else if (kind === 'v' && wire.length === 10) {
      frame = { kind: 'bag-void', scope, entry: { ...details, type: 'void', targetId: reference, reason: value } };
    } else if (kind === 'b' && wire.length === 10 && Array.isArray(value)) {
      if (!value.every(pair => Array.isArray(pair) && pair.length === 2)) return null;
      const trees = value.map(([species, count]) => ({ species, count }));
      frame = { kind: 'bagup', scope, entry: { ...details, type: 'bagup', cacheId: reference, trees } };
    } else if (kind === 'p' && wire.length === 13) {
      frame = { kind: 'pin', scope, entry: {
        ...details, type: 'pin', kind: reference, position: value,
        ...(note === null ? {} : { note }),
        ...(cacheId === null ? {} : { cacheId }),
        ...(pieceId === null ? {} : { pieceId }),
      } };
    } else if (kind === 'r' && wire.length === 10) {
      frame = { kind: 'pin-resolved', scope, entry: {
        ...details, type: 'pin-resolved', pinId: reference, ...(value === null ? {} : { note: value }),
      } };
    } else if (kind === 's' && wire.length === 10) {
      frame = { kind: 'piece-status', scope, entry: { ...details, type: 'piece-status', pieceId: reference, status: value } };
    } else {
      return null;
    }
    const canonical = encodeBagFrame(frame);
    return canonical.length === input.length && canonical.every((byte, index) => byte === input[index]) ? frame : null;
  } catch {
    return null;
  }
}

/** Callers check that a void targets a bag-up belonging to the same planter. */
export function bagFrameFor(entry: RadioLogEntry, blockId: string, planterId: string): BagFrame {
  if (entry.blockId !== blockId || (entry.type !== 'void' && entry.planterId !== planterId)) {
    throw new Error('Radio log entry belongs to another block or planter');
  }
  const scope = bagScopeFor(blockId, planterId);
  if (entry.type === 'bagup') {
    const { blockId: _block, planterId: _planter, ...fields } = entry;
    return { kind: 'bagup', scope, entry: fields };
  }
  switch (entry.type) {
    case 'void': {
      const { blockId: _block, ...fields } = entry;
      return { kind: 'bag-void', scope, entry: fields };
    }
    case 'pin': {
      const { blockId: _block, planterId: _planter, ...fields } = entry;
      return { kind: 'pin', scope, entry: fields };
    }
    case 'pin-resolved': {
      const { blockId: _block, planterId: _planter, ...fields } = entry;
      return { kind: 'pin-resolved', scope, entry: fields };
    }
    case 'piece-status': {
      const { blockId: _block, planterId: _planter, ...fields } = entry;
      return { kind: 'piece-status', scope, entry: fields };
    }
  }
}

/** Resolve the omitted IDs using the context assigned to the authenticated peer. */
export function bagEntryFor(frame: BagFrame, blockId: string, planterId: string): RadioLogEntry | null {
  if (frame.scope !== bagScopeFor(blockId, planterId)) return null;
  return frame.kind === 'bag-void' ? { ...frame.entry, blockId } : { ...frame.entry, blockId, planterId };
}

export function bagAckFor(frame: BagFrame): BagAck {
  return { kind: 'bag-ack', scope: frame.scope, entryId: frame.entry.id, digest: shortDigest(encodeBagFrame(frame)) };
}

export function matchesBagAck(frame: BagFrame, ack: BagAck): boolean {
  if (frame.scope !== ack.scope || frame.entry.id !== ack.entryId) return false;
  try {
    return bagAckFor(frame).digest === ack.digest;
  } catch {
    return false;
  }
}
