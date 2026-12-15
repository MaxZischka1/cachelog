import { joinScope, type JoinContext, type JoinFrame } from './join';
import { BossJoinInbox, JOIN_LIMITS, joinReplacement } from './joinBoss';
import { PlanterJoin } from './joinPlanter';

const bossKey = new Uint8Array(32).fill(7);
const bossNode = 0xb0b0b0b0;
const samKey = new Uint8Array(32).fill(9);
const samNode = 0x7f3a0001;
const scope = joinScope('block-1', bossNode, bossKey);

let clock = 1_000_000;
let counter = 0;
const rnd = (n: number) => Uint8Array.from({ length: n }, (_, i) => (++counter * 31 + i * 7) & 0xff);
const time = { now: () => clock, random: rnd };

const ctxFor = (planterId: string, node: number, key: Uint8Array): JoinContext => ({
  scope, planterId, boss: { node: bossNode, key: bossKey }, planter: { node, key },
});

function makeBoss(bound = new Map<number, string>()) {
  return new BossJoinInbox({ node: bossNode, key: bossKey, scope }, {
    ...time, planterIds: () => new Set(['sam', 'kit']), boundNodes: () => bound,
  });
}

/** Runs the honest exchange and returns both codes. */
function pair(boss: BossJoinInbox, planter: PlanterJoin, node = samNode) {
  const req = planter.due()!;
  const challenge = boss.onFrame(req, node)!.frame as Extract<JoinFrame, { kind: 'join-challenge' }>;
  const reveal = planter.onChallenge(challenge, bossNode)!;
  expect(boss.onFrame(reveal, node)).toBeNull();
  return { req, challenge, reveal };
}

beforeEach(() => { clock += 10 * 60_000; });

describe('honest join', () => {
  it('shows the same code on both phones and allows only after a tap', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    pair(boss, planter);
    const [request] = boss.ready();
    expect(request.code).toBe(planter.code);
    expect(request.planterId).toBe('sam');
    expect(planter.state).toBe('waiting');
    const allowed = boss.allow(request.session)!;
    const reply = boss.allowReply(allowed);
    expect(reply.frame.kind).toBe('join-allow');
    expect(planter.onAllow(reply.frame as Extract<JoinFrame, { kind: 'join-allow' }>, bossNode)).toBe(true);
    expect(planter.state).toBe('allowed');
  });

  it('never allows by itself and a duplicate request gets the same challenge, slowly', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const { req, challenge } = pair(boss, planter);
    expect(boss.ready()).toHaveLength(1);
    expect(boss.ready()[0].state).toBe('ready');
    // A repeat of the request after the reveal is not answered again (state is no longer challenged).
    expect(boss.onFrame(req, samNode)).toBeNull();
    expect(challenge.nonce).toHaveLength(16);
  });

  it('answers a repeated request before the reveal with the same challenge, rate limited', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const req = planter.due()!;
    const first = boss.onFrame(req, samNode)!.frame as Extract<JoinFrame, { kind: 'join-challenge' }>;
    expect(boss.onFrame(req, samNode)).toBeNull();
    clock += JOIN_LIMITS.resendMs + 1;
    const again = boss.onFrame(req, samNode)!.frame as Extract<JoinFrame, { kind: 'join-challenge' }>;
    expect(again.nonce).toEqual(first.nonce);
  });

  it('expires stale requests', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    pair(boss, planter);
    const [request] = boss.ready();
    clock += JOIN_LIMITS.expiresMs + 1;
    expect(boss.ready()).toHaveLength(0);
    expect(boss.allow(request.session)).toBeNull();
    expect(planter.state).toBe('expired');
    expect(planter.due()).toBeNull();
  });
});

describe('hostile input on the boss', () => {
  const planterFrame = (planterId = 'sam', node = samNode, key = samKey) =>
    new PlanterJoin(ctxFor(planterId, node, key), time).due()!;

  it('ignores requests for another boss, another block, unknown planters, or the boss key', () => {
    const boss = makeBoss();
    const base = planterFrame() as Extract<JoinFrame, { kind: 'join-req' }>;
    expect(boss.onFrame({ ...base, boss: 0x01020304 }, samNode)).toBeNull();
    expect(boss.onFrame({ ...base, scope: '0000000000000000' }, samNode)).toBeNull();
    expect(boss.onFrame(planterFrame('mallory'), samNode)).toBeNull();
    expect(boss.onFrame({ ...base, key: bossKey }, samNode)).toBeNull();
    expect(boss.onFrame(base, bossNode)).toBeNull();
    expect(boss.onFrame(base, 0xffffffff)).toBeNull();
    expect(boss.waiting()).toBe(0);
  });

  it('ignores a radio already bound to a different planter', () => {
    const boss = makeBoss(new Map([[samNode, 'kit']]));
    expect(boss.onFrame(planterFrame('sam'), samNode)).toBeNull();
  });

  it('drops a session whose reveal does not match the commitment', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const req = planter.due()!;
    boss.onFrame(req, samNode);
    const session = (req as Extract<JoinFrame, { kind: 'join-req' }>).commit.slice(0, 16);
    expect(boss.onFrame({ kind: 'join-reveal', boss: bossNode, session, nonce: new Uint8Array(16).fill(1) }, samNode)).toBeNull();
    expect(boss.ready()).toHaveLength(0);
    expect(boss.waiting()).toBe(0);
  });

  it('ignores a reveal from a different radio than the one that asked', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const { reveal } = pair(boss, planter);
    const boss2 = makeBoss();
    const planter2 = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const req2 = planter2.due()!;
    const challenge2 = boss2.onFrame(req2, samNode)!.frame as Extract<JoinFrame, { kind: 'join-challenge' }>;
    const reveal2 = planter2.onChallenge(challenge2, bossNode)!;
    expect(boss2.onFrame(reveal2, 0x12345678)).toBeNull();
    expect(boss2.ready()).toHaveLength(0);
    expect(reveal.kind).toBe('join-reveal');
  });

  it('rate limits floods: per radio, per air window, per planter and total', () => {
    const boss = makeBoss();
    let accepted = 0;
    for (let i = 0; i < 40; i++) {
      const key = new Uint8Array(32).fill(20 + i);
      const f = new PlanterJoin(ctxFor('sam', 0x1000 + i, key), time).due()!;
      if (boss.onFrame(f, 0x1000 + i)) accepted++;
    }
    expect(accepted).toBeLessThanOrEqual(JOIN_LIMITS.maxPerPlanter);
    // One radio opening many sessions is limited to one per interval.
    const boss2 = makeBoss();
    let sameRadio = 0;
    for (let i = 0; i < 5; i++) {
      const key = new Uint8Array(32).fill(60 + i);
      if (boss2.onFrame(new PlanterJoin(ctxFor('kit', samNode, key), time).due()!, samNode)) sameRadio++;
    }
    expect(sameRadio).toBe(1);
    clock += JOIN_LIMITS.perNodeMs + 1;
    expect(boss2.onFrame(new PlanterJoin(ctxFor('kit', samNode, new Uint8Array(32).fill(99)), time).due()!, samNode)).not.toBeNull();
  });

  it('only allows a session that is ready', () => {
    const boss = makeBoss();
    const planter = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const req = planter.due()!;
    boss.onFrame(req, samNode);
    expect(boss.allow((req as Extract<JoinFrame, { kind: 'join-req' }>).commit.slice(0, 16))).toBeNull();
    expect(boss.allow('0000000000000000')).toBeNull();
  });
});

describe('key substitution on the air', () => {
  it('shows a different code to the boss than the planter when an attacker swaps the key', () => {
    const boss = makeBoss();
    const sam = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    const malKey = new Uint8Array(32).fill(66);
    const malNode = 0x66660001;
    const mal = new PlanterJoin(ctxFor('sam', malNode, malKey), time);
    // Mal forwards its own request to the boss (with its own key) and relays the boss's challenge
    // to Sam as if from the boss radio.
    const malReq = mal.due()!;
    const challenge = boss.onFrame(malReq, malNode)!.frame as Extract<JoinFrame, { kind: 'join-challenge' }>;
    sam.due();
    const samReveal = sam.onChallenge({ ...challenge, planter: samNode, session: sam.session }, bossNode)!;
    expect(samReveal.kind).toBe('join-reveal');
    const malReveal = mal.onChallenge({ ...challenge, planter: malNode }, bossNode)!;
    boss.onFrame(malReveal, malNode);
    const [request] = boss.ready();
    expect(request.node).toBe(malNode);
    expect(request.code).not.toBe(sam.code);
  });

  it('planter accepts one challenge only, from the boss radio, for its own session', () => {
    const sam = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    sam.due();
    const good = { kind: 'join-challenge' as const, planter: samNode, session: sam.session, nonce: new Uint8Array(16).fill(4) };
    expect(sam.onChallenge(good, 0x99999999)).toBeNull();
    expect(sam.onChallenge({ ...good, session: '0000000000000000' }, bossNode)).toBeNull();
    expect(sam.onChallenge({ ...good, planter: 5 }, bossNode)).toBeNull();
    expect(sam.onChallenge(good, bossNode)).not.toBeNull();
    const code = sam.code;
    expect(sam.onChallenge({ ...good, nonce: new Uint8Array(16).fill(5) }, bossNode)).toBeNull();
    expect(sam.code).toBe(code);
  });

  it('planter rejects an allow before a challenge, from another sender or for another session', () => {
    const sam = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    sam.due();
    const allow = { kind: 'join-allow' as const, session: sam.session, planterId: 'sam' };
    expect(sam.onAllow(allow, bossNode)).toBe(false);
    sam.onChallenge({ kind: 'join-challenge', planter: samNode, session: sam.session, nonce: new Uint8Array(16).fill(4) }, bossNode);
    expect(sam.onAllow(allow, 0x12121212)).toBe(false);
    expect(sam.onAllow({ ...allow, session: '1111111111111111' }, bossNode)).toBe(false);
    expect(sam.onAllow({ ...allow, planterId: 'kit' }, bossNode)).toBe(false);
    expect(sam.onAllow(allow, bossNode)).toBe(true);
  });

  it('retries are bounded', () => {
    const sam = new PlanterJoin(ctxFor('sam', samNode, samKey), time);
    let sent = 0;
    for (let i = 0; i < 50; i++) {
      if (sam.due()) sent++;
      clock += 10_001;
      if (sam.state === 'expired') break;
    }
    expect(sent).toBeLessThanOrEqual(8);
  });
});

describe('replacing a saved radio', () => {
  const saved = [{ planterId: 'sam', node: samNode, key: samKey }, { planterId: 'kit', node: 0x222, key: new Uint8Array(32).fill(3) }];
  it('classifies new, same, replace and conflict', () => {
    expect(joinReplacement([], { planterId: 'sam', node: samNode, key: samKey }).kind).toBe('new');
    expect(joinReplacement(saved, { planterId: 'sam', node: samNode, key: samKey }).kind).toBe('same');
    expect(joinReplacement(saved, { planterId: 'sam', node: 0x999, key: new Uint8Array(32).fill(5) }).kind).toBe('replace');
    expect(joinReplacement(saved, { planterId: 'sam', node: 0x222, key: new Uint8Array(32).fill(5) }).kind).toBe('conflict');
    expect(joinReplacement(saved, { planterId: 'sam', node: 0x999, key: new Uint8Array(32).fill(3) }).kind).toBe('conflict');
  });
});
