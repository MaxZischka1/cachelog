import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { fromByteArray, toByteArray } from 'base64-js';

/**
 * CJ1: join-request pairing frames. Request, challenge and reveal travel as unauthenticated
 * broadcasts on PRIVATE_APP, so everything in them is hostile input. Allow and plan-held travel
 * as PKI direct messages and are authenticated by the radio against a pinned key.
 *
 * The short code is a commit-and-reveal comparison: the planter commits to a secret nonce before
 * it sees the boss's nonce, and reveals only afterwards. Hashing both public keys alone would
 * not be enough, because an attacker could search for a substitute key that shows the same code.
 */
export const JOIN_VERSION = 'CJ1';
const MAX_BYTES = 200;
const hex = (n: number) => new RegExp(`^[0-9a-f]{${n}}$`);
const isHex16 = (v: unknown): v is string => typeof v === 'string' && hex(16).test(v);
const isHex32 = (v: unknown): v is string => typeof v === 'string' && hex(32).test(v);

export type JoinFrame =
  | { kind: 'join-req'; boss: number; scope: string; planterId: string; key: Uint8Array; commit: string }
  | { kind: 'join-challenge'; planter: number; session: string; nonce: Uint8Array }
  | { kind: 'join-reveal'; boss: number; session: string; nonce: Uint8Array }
  | { kind: 'join-allow'; session: string; planterId: string }
  | { kind: 'plan-held'; scope: string; planterId: string; version: number; publishedAt: string };

export interface JoinContext {
  scope: string;
  planterId: string;
  boss: { node: number; key: Uint8Array };
  planter: { node: number; key: Uint8Array };
}

export function isNodeNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n < 0xffffffff;
}

const isKey = (k: unknown): k is Uint8Array => k instanceof Uint8Array && k.length === 32 && k.some(b => b !== 0);
const isId = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && [...s].length <= 64 &&
  !/[\p{C}\p{Z}]/u.test(s);
const isNonce = (n: unknown): n is Uint8Array => n instanceof Uint8Array && n.length === 16;
const b64 = (key: Uint8Array) => fromByteArray(key).replace(/=+$/, '');

function unb64(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]{43}$/.test(value)) return null;
  try {
    const bytes = toByteArray(value + '=');
    return bytes.length === 32 && b64(bytes) === value ? bytes : null;
  } catch {
    return null;
  }
}

const digest = (parts: unknown[]) => sha256(new TextEncoder().encode(JSON.stringify(parts)));

/** Binds a join to one block and one boss radio, so a request cannot be replayed on another. */
export function joinScope(blockId: string, bossNode: number, bossKey: Uint8Array): string {
  return bytesToHex(digest([JOIN_VERSION, 'scope', blockId, bossNode, bytesToHex(bossKey)]).slice(0, 8));
}

function contextParts(ctx: JoinContext) {
  return [ctx.scope, ctx.planterId, ctx.boss.node, bytesToHex(ctx.boss.key), ctx.planter.node, bytesToHex(ctx.planter.key)];
}

/** 128-bit commitment to the planter's nonce, bound to both keys. Its first 16 hex characters name the session. */
export function joinCommit(ctx: JoinContext, planterNonce: Uint8Array): string {
  return bytesToHex(digest([JOIN_VERSION, 'commit', ...contextParts(ctx), bytesToHex(planterNonce)]).slice(0, 16));
}

export function joinCommitMatches(ctx: JoinContext, planterNonce: Uint8Array, commit: string): boolean {
  return isNonce(planterNonce) && joinCommit(ctx, planterNonce) === commit;
}

/** Six digits both people compare. Only meaningful once the commitment has been checked. */
export function joinCode(ctx: JoinContext, planterNonce: Uint8Array, bossNonce: Uint8Array): string {
  const d = digest([JOIN_VERSION, 'code', ...contextParts(ctx), bytesToHex(planterNonce), bytesToHex(bossNonce)]);
  const n = ((d[0] << 24) | (d[1] << 16) | (d[2] << 8) | d[3]) >>> 0;
  return String(n % 1_000_000).padStart(6, '0');
}

export const formatJoinCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

function parts(frame: JoinFrame): unknown[] {
  switch (frame.kind) {
    case 'join-req':
      if (isNodeNumber(frame.boss) && isHex16(frame.scope) && isId(frame.planterId) && isKey(frame.key) && isHex32(frame.commit))
        return [JOIN_VERSION, 'q', frame.boss, frame.scope, frame.planterId, b64(frame.key), frame.commit];
      break;
    case 'join-challenge':
      if (isNodeNumber(frame.planter) && isHex16(frame.session) && isNonce(frame.nonce))
        return [JOIN_VERSION, 'c', frame.planter, frame.session, bytesToHex(frame.nonce)];
      break;
    case 'join-reveal':
      if (isNodeNumber(frame.boss) && isHex16(frame.session) && isNonce(frame.nonce))
        return [JOIN_VERSION, 'r', frame.boss, frame.session, bytesToHex(frame.nonce)];
      break;
    case 'join-allow':
      if (isHex16(frame.session) && isId(frame.planterId)) return [JOIN_VERSION, 'a', frame.session, frame.planterId];
      break;
    case 'plan-held':
      if (isHex16(frame.scope) && isId(frame.planterId) && Number.isInteger(frame.version) && frame.version >= 1 &&
          frame.version <= 2147483647 && isId(frame.publishedAt) && Number.isFinite(Date.parse(frame.publishedAt)))
        return [JOIN_VERSION, 'h', frame.scope, frame.planterId, frame.version, frame.publishedAt];
      break;
  }
  throw new Error('Invalid join frame');
}

export function encodeJoinFrame(frame: JoinFrame): Uint8Array {
  const bytes = new TextEncoder().encode(JSON.stringify(parts(frame)));
  if (bytes.length > MAX_BYTES) throw new Error('Join frame exceeds 200 bytes');
  return bytes;
}

const fromHex = (h: string) => Uint8Array.from(h.match(/.{2}/g)!, b => parseInt(b, 16));

export function decodeJoinFrame(input: Uint8Array): JoinFrame | null {
  if (input.length > MAX_BYTES) return null;
  try {
    const w: unknown = JSON.parse(new TextDecoder().decode(input));
    if (!Array.isArray(w) || w[0] !== JOIN_VERSION) return null;
    let frame: JoinFrame;
    if (w[1] === 'q' && w.length === 7) {
      const key = unb64(w[5]);
      if (!key) return null;
      frame = { kind: 'join-req', boss: w[2], scope: w[3], planterId: w[4], key, commit: w[6] };
    } else if (w[1] === 'c' && w.length === 5 && isHex32(w[4])) {
      frame = { kind: 'join-challenge', planter: w[2], session: w[3], nonce: fromHex(w[4]) };
    } else if (w[1] === 'r' && w.length === 5 && isHex32(w[4])) {
      frame = { kind: 'join-reveal', boss: w[2], session: w[3], nonce: fromHex(w[4]) };
    } else if (w[1] === 'a' && w.length === 4) {
      frame = { kind: 'join-allow', session: w[2], planterId: w[3] };
    } else if (w[1] === 'h' && w.length === 6) {
      frame = { kind: 'plan-held', scope: w[2], planterId: w[3], version: w[4], publishedAt: w[5] };
    } else return null;
    const canonical = encodeJoinFrame(frame);
    return canonical.length === input.length && canonical.every((b, i) => b === input[i]) ? frame : null;
  } catch {
    return null;
  }
}

type CryptoLike = { getRandomValues<T extends ArrayBufferView>(array: T): T };

/**
 * Cryptographically secure bytes or an error. Never falls back to Math.random: the commitment
 * is only worth something if the nonce cannot be guessed.
 */
export function secureRandom(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  const g = globalThis as { crypto?: CryptoLike; expo?: { uuidv4?: () => string } };
  if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
    try { g.crypto.getRandomValues(bytes); return bytes; } catch { /* try native uuid */ }
  }
  const uuid = g.expo?.uuidv4;
  if (typeof uuid === 'function') {
    let filled = 0;
    while (filled < n) {
      const chunk = uuid().replace(/-/g, '');
      if (!/^[0-9a-f]{32}$/.test(chunk)) throw new Error('No secure random source on this phone');
      // Skip the bytes that hold the fixed UUID version and variant bits.
      for (const i of [0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14, 15]) {
        if (filled < n) bytes[filled++] = parseInt(chunk.slice(i * 2, i * 2 + 2), 16);
      }
    }
    return bytes;
  }
  throw new Error('No secure random source on this phone');
}
