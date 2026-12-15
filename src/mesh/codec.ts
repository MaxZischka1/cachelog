import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

export type Assignment = { kind: 'plan'; scope: string; revision: number; publishedAt: string; pieceId: string; cacheId: string };
export type Receipt = { kind: 'received' | 'confirmed'; scope: string; revision: number; digest: string };
export type Frame = Assignment | Receipt;

const token = /^[a-f0-9]{16}$/;
// Python str.isprintable accepts ASCII space and excludes other Unicode separators and controls.
const isId = (s: unknown): s is string => typeof s === 'string' && s.length > 0 &&
  [...s].length <= 100 && !/[\p{C}\p{Z}]/u.test(s.replace(/ /g, ''));

function wire(parts: unknown[]): Uint8Array {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  if (bytes.length > 200) throw new Error('Assignment exceeds 200 bytes');
  return bytes;
}

function shortDigest(bytes: Uint8Array): string {
  return bytesToHex(sha256(bytes).slice(0, 8));
}

export function scopeFor(blockId: string, planterId: string, baselinePublishedAt?: string): string {
  if (!isId(blockId) || !isId(planterId)) throw new Error('Invalid block or planter ID');
  if (baselinePublishedAt !== undefined && !isId(baselinePublishedAt)) throw new Error('Invalid baseline publication time');
  return shortDigest(wire(baselinePublishedAt === undefined
    ? [blockId, planterId]
    : [blockId, planterId, baselinePublishedAt]));
}

export function encodeFrame(frame: Frame): Uint8Array {
  if (!token.test(frame.scope) || !Number.isInteger(frame.revision) ||
      frame.revision < 1 || frame.revision > 2147483647) throw new Error('Invalid scope or revision');
  const base = ['CL1', frame.kind, frame.scope, frame.revision];
  if (frame.kind === 'plan' && [frame.publishedAt, frame.pieceId, frame.cacheId].every(isId))
    return wire([...base, frame.publishedAt, frame.pieceId, frame.cacheId]);
  if ((frame.kind === 'received' || frame.kind === 'confirmed') && token.test(frame.digest))
    return wire([...base, frame.digest]);
  throw new Error('Invalid assignment frame');
}

export const digestFor = (plan: Assignment): string => shortDigest(encodeFrame(plan));

export function decodeFrame(input: Uint8Array): Frame | null {
  if (input.length > 200) return null;
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(input));
    if (!Array.isArray(v) || v[0] !== 'CL1' || typeof v[2] !== 'string') return null;
    const [ ,kind,scope,revision,publishedAt,pieceId,cacheId] = v;
    let frame: Frame;
    if (kind === 'plan' && v.length === 7) frame = {kind,scope,revision,publishedAt,pieceId,cacheId};
    else if ((kind === 'received' || kind === 'confirmed') && v.length === 5 && typeof publishedAt === 'string')
      frame = {kind,scope,revision,digest:publishedAt};
    else return null;
    const canonical = encodeFrame(frame);
    return canonical.length === input.length && canonical.every((byte, i) => byte === input[i]) ? frame : null;
  } catch {
    return null;
  }
}
