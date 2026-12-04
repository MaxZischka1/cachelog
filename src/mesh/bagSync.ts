import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import type { BagUpEntry, SpeciesCount, VoidEntry } from '../core/types';

type BagUpFrame = { kind: 'bagup'; scope: string; entry: Omit<BagUpEntry, 'blockId' | 'planterId'> };
type BagVoidFrame = { kind: 'bag-void'; scope: string; entry: Omit<VoidEntry, 'blockId'> };
export type BagFrame = BagUpFrame | BagVoidFrame;
export type BagAck = { kind: 'bag-ack'; scope: string; entryId: string; digest: string };
export type BagSyncFrame = BagFrame | BagAck;

const VERSION = 'CB1';
const MAX_BYTES = 200;
const token = /^[a-f0-9]{16}$/;
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function jsonBytes(parts: unknown[]): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(parts));
}

function shortDigest(bytes: Uint8Array): string {
  return bytesToHex(sha256(bytes).slice(0, 8));
}

/** The scope binds a frame to the block and planter assigned to the authenticated peer. */
export function bagScopeFor(blockId: string, planterId: string): string {
  if (!isText(blockId) || !isText(planterId)) throw new Error('Invalid bag-up block or planter');
  return shortDigest(jsonBytes([VERSION, blockId, planterId]));
}

function validCounts(value: unknown): value is SpeciesCount[] {
  return Array.isArray(value) && value.length > 0 && [...value].every(tree =>
    tree && isText(tree.species) && Number.isSafeInteger(tree.count) && tree.count > 0,
  );
}

function frameParts(frame: BagSyncFrame): unknown[] {
  if (typeof frame.scope !== 'string' || !token.test(frame.scope)) throw new Error('Invalid bag-up scope');
  if (frame.kind === 'bag-ack') {
    if (!isText(frame.entryId) || typeof frame.digest !== 'string' || !token.test(frame.digest)) {
      throw new Error('Invalid bag-up acknowledgement');
    }
    return [VERSION, 'a', frame.scope, frame.entryId, frame.digest];
  }

  const { id, day, createdAt, deviceId, author } = frame.entry;
  if (![id, day, createdAt, deviceId, author].every(isText) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(createdAt))) {
    throw new Error('Invalid bag-up log details');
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
  throw new Error('Invalid bag-up log entry');
}

export function encodeBagFrame(frame: BagSyncFrame): Uint8Array {
  const bytes = jsonBytes(frameParts(frame));
  if (bytes.length > MAX_BYTES) throw new Error('Bag-up update exceeds 200 bytes. Share it in a crew update file.');
  return bytes;
}

export function decodeBagFrame(input: Uint8Array): BagSyncFrame | null {
  if (input.length > MAX_BYTES) return null;
  try {
    const wire: unknown = JSON.parse(new TextDecoder().decode(input));
    if (!Array.isArray(wire) || wire[0] !== VERSION) return null;
    const [, kind, scope, id, day, createdAt, deviceId, author, reference, value] = wire;
    const details = { id, day, createdAt, deviceId, author };
    let frame: BagSyncFrame;
    if (kind === 'a' && wire.length === 5) {
      frame = { kind: 'bag-ack', scope, entryId: id, digest: day };
    } else if (kind === 'v' && wire.length === 10) {
      frame = { kind: 'bag-void', scope, entry: { ...details, type: 'void', targetId: reference, reason: value } };
    } else if (kind === 'b' && wire.length === 10 && Array.isArray(value)) {
      if (!value.every(pair => Array.isArray(pair) && pair.length === 2)) return null;
      const trees = value.map(([species, count]) => ({ species, count }));
      frame = { kind: 'bagup', scope, entry: { ...details, type: 'bagup', cacheId: reference, trees } };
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
export function bagFrameFor(entry: BagUpEntry | VoidEntry, blockId: string, planterId: string): BagFrame {
  if (entry.blockId !== blockId || (entry.type === 'bagup' && entry.planterId !== planterId)) {
    throw new Error('Bag-up belongs to another block or planter');
  }
  const scope = bagScopeFor(blockId, planterId);
  if (entry.type === 'bagup') {
    const { blockId: _block, planterId: _planter, ...fields } = entry;
    return { kind: 'bagup', scope, entry: fields };
  }
  const { blockId: _block, ...fields } = entry;
  return { kind: 'bag-void', scope, entry: fields };
}

/** Resolve the omitted IDs using the context assigned to the authenticated peer. */
export function bagEntryFor(frame: BagFrame, blockId: string, planterId: string): BagUpEntry | VoidEntry | null {
  if (frame.scope !== bagScopeFor(blockId, planterId)) return null;
  return frame.kind === 'bagup' ? { ...frame.entry, blockId, planterId } : { ...frame.entry, blockId };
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
