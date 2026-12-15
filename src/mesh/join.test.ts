import { decodeJoinFrame, encodeJoinFrame, joinCode, joinCommit, joinScope, secureRandom, type JoinContext } from './join';

const bossKey = new Uint8Array(32).fill(7);
const planterKey = new Uint8Array(32).fill(9);
const nonceP = new Uint8Array(16).fill(1);
const nonceB = new Uint8Array(16).fill(2);
const ctx: JoinContext = {
  scope: joinScope('block-1', 0xb0b0b0b0, bossKey), planterId: 'sam-id',
  boss: { node: 0xb0b0b0b0, key: bossKey }, planter: { node: 0x7f3a1234, key: planterKey },
};
const enc = (s: string) => new TextEncoder().encode(s);

describe('join frames', () => {
  it('round-trips every kind within 200 bytes', () => {
    const commit = joinCommit(ctx, nonceP);
    const frames = [
      { kind: 'join-req' as const, boss: ctx.boss.node, scope: ctx.scope, planterId: 'sam-id', key: planterKey, commit },
      { kind: 'join-challenge' as const, planter: ctx.planter.node, session: commit.slice(0, 16), nonce: nonceB },
      { kind: 'join-reveal' as const, boss: ctx.boss.node, session: commit.slice(0, 16), nonce: nonceP },
      { kind: 'join-allow' as const, session: commit.slice(0, 16), planterId: 'sam-id' },
      { kind: 'plan-held' as const, scope: ctx.scope, planterId: 'sam-id', version: 3, publishedAt: '2026-12-05T13:00:00.000Z' },
    ];
    for (const frame of frames) {
      const bytes = encodeJoinFrame(frame);
      expect(bytes.length).toBeLessThanOrEqual(200);
      expect(decodeJoinFrame(bytes)).toEqual(frame);
    }
  });

  it('rejects non-canonical, oversized, truncated and malformed input', () => {
    const commit = joinCommit(ctx, nonceP);
    const good = new TextDecoder().decode(encodeJoinFrame({ kind: 'join-allow', session: commit.slice(0, 16), planterId: 'a' }));
    expect(decodeJoinFrame(enc(good))).not.toBeNull();
    expect(decodeJoinFrame(enc(good.replace('[', '[ ')))).toBeNull();
    expect(decodeJoinFrame(enc(good.replace('CJ1', 'CJ2')))).toBeNull();
    expect(decodeJoinFrame(enc(good.slice(0, -2)))).toBeNull();
    expect(decodeJoinFrame(new Uint8Array(201).fill(32))).toBeNull();
    expect(decodeJoinFrame(enc('["CJ1","q",1,"x"]'))).toBeNull();
    expect(decodeJoinFrame(enc('["CJ1","q",-1,"0123456789abcdef","a","' + 'A'.repeat(43) + '","' + '0'.repeat(32) + '"]'))).toBeNull();
    expect(decodeJoinFrame(enc('not json'))).toBeNull();
  });

  it('refuses to encode an all-zero key or a node outside the valid range', () => {
    const commit = joinCommit(ctx, nonceP);
    expect(() => encodeJoinFrame({ kind: 'join-req', boss: 1, scope: ctx.scope, planterId: 'a', key: new Uint8Array(32), commit })).toThrow();
    expect(() => encodeJoinFrame({ kind: 'join-req', boss: 0xffffffff, scope: ctx.scope, planterId: 'a', key: planterKey, commit })).toThrow();
  });
});

describe('short code', () => {
  it('is six digits and depends on both keys, both nodes and both nonces', () => {
    const code = joinCode(ctx, nonceP, nonceB);
    expect(code).toMatch(/^\d{6}$/);
    const other = (patch: Partial<JoinContext>) => joinCode({ ...ctx, ...patch }, nonceP, nonceB);
    expect(other({ planter: { ...ctx.planter, key: new Uint8Array(32).fill(10) } })).not.toBe(code);
    expect(other({ boss: { ...ctx.boss, key: new Uint8Array(32).fill(8) } })).not.toBe(code);
    expect(other({ planter: { ...ctx.planter, node: 0x11111111 } })).not.toBe(code);
    expect(joinCode(ctx, new Uint8Array(16).fill(3), nonceB)).not.toBe(code);
    expect(joinCode(ctx, nonceP, new Uint8Array(16).fill(3))).not.toBe(code);
  });

  it('commitment binds the planter key and nonce', () => {
    const a = joinCommit(ctx, nonceP);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(joinCommit({ ...ctx, planter: { ...ctx.planter, key: new Uint8Array(32).fill(10) } }, nonceP)).not.toBe(a);
    expect(joinCommit(ctx, new Uint8Array(16).fill(5))).not.toBe(a);
  });
});

describe('secureRandom', () => {
  it('returns the requested length and varies', () => {
    const a = secureRandom(16);
    expect(a).toHaveLength(16);
    expect(secureRandom(16)).not.toEqual(a);
  });
  it('throws instead of using a weak source', () => {
    const g = globalThis as { crypto?: unknown };
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(() => secureRandom(16)).toThrow('No secure random source');
    } finally {
      if (saved) Object.defineProperty(globalThis, 'crypto', saved); else delete g.crypto;
    }
  });
});
