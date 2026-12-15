import { isNodeNumber, joinCode, joinCommitMatches, type JoinContext, type JoinFrame } from './join';

export const JOIN_LIMITS = {
  /** A request that is not allowed within this time is dropped. */
  expiresMs: 5 * 60_000,
  maxPending: 8,
  maxPerPlanter: 3,
  /** New sessions from the whole air, per window. */
  newSessionsPerWindow: 6,
  windowMs: 60_000,
  /** A radio may open a new session only this often. */
  perNodeMs: 20_000,
  /** Repeat of the same request answered at most this often. */
  resendMs: 8_000,
} as const;

export type JoinState = 'challenged' | 'ready' | 'allowed';

export interface JoinRequest {
  session: string;
  planterId: string;
  node: number;
  key: Uint8Array;
  state: JoinState;
  /** Present once the reveal checked out. */
  code?: string;
  receivedAt: number;
  challenge: Uint8Array;
  commit: string;
  lastReplyAt: number;
}

export interface BossIdentity {
  node: number;
  key: Uint8Array;
  scope: string;
}

export interface BossJoinOptions {
  now: () => number;
  random: (n: number) => Uint8Array;
  /** Planter IDs on the current plan. */
  planterIds: () => ReadonlySet<string>;
  /** Radios already bound to a planter, so a request cannot claim one they hold. */
  boundNodes: () => ReadonlyMap<number, string>;
}

export interface JoinReply {
  frame: JoinFrame;
  /** Broadcast for challenge, direct (PKI) for allow. */
  to: number;
}

/**
 * Boss-side join table. Everything arriving here is attacker-controlled: it validates strictly,
 * rate-limits, expires, and never allows anything by itself. Allowing is a separate human step.
 */
export class BossJoinInbox {
  private readonly sessions = new Map<string, JoinRequest>();
  private readonly starts: number[] = [];
  private readonly lastStartByNode = new Map<number, number>();

  constructor(private readonly self: BossIdentity, private readonly options: BossJoinOptions) {}

  private sweep() {
    const now = this.options.now();
    for (const [id, r] of this.sessions) {
      if (now - r.receivedAt > JOIN_LIMITS.expiresMs) this.sessions.delete(id);
    }
    while (this.starts.length && now - this.starts[0] > JOIN_LIMITS.windowMs) this.starts.shift();
    for (const [node, at] of this.lastStartByNode) if (now - at > JOIN_LIMITS.perNodeMs) this.lastStartByNode.delete(node);
  }

  /** Requests the boss can act on: the reveal checked out and nobody has allowed it yet. */
  ready(): JoinRequest[] {
    this.sweep();
    return [...this.sessions.values()].filter(r => r.state === 'ready');
  }

  /** Sessions still waiting for the planter's reveal (no code to show yet). */
  waiting(): number {
    this.sweep();
    return [...this.sessions.values()].filter(r => r.state === 'challenged').length;
  }

  siblings(request: JoinRequest): JoinRequest[] {
    return this.ready().filter(r => r.planterId === request.planterId && r.session !== request.session);
  }

  onFrame(frame: JoinFrame, from: number): JoinReply | null {
    this.sweep();
    if (!isNodeNumber(from) || from === this.self.node) return null;
    if (frame.kind === 'join-req') return this.onRequest(frame, from);
    if (frame.kind === 'join-reveal') return this.onReveal(frame, from);
    return null;
  }

  private context(request: JoinRequest): JoinContext {
    return {
      scope: this.self.scope, planterId: request.planterId,
      boss: { node: this.self.node, key: this.self.key }, planter: { node: request.node, key: request.key },
    };
  }

  private onRequest(frame: Extract<JoinFrame, { kind: 'join-req' }>, from: number): JoinReply | null {
    const now = this.options.now();
    if (frame.boss !== this.self.node || frame.scope !== this.self.scope) return null;
    if (!this.options.planterIds().has(frame.planterId)) return null;
    if (frame.key.every((b, i) => b === this.self.key[i])) return null;
    const bound = this.options.boundNodes().get(from);
    if (bound !== undefined && bound !== frame.planterId) return null;
    const session = frame.commit.slice(0, 16);
    const existing = this.sessions.get(session);
    if (existing) {
      // A repeat of a request we already hold: same radio, same key. Resend the same challenge, slowly.
      if (existing.node !== from || existing.commit !== frame.commit || existing.planterId !== frame.planterId ||
          !existing.key.every((b, i) => b === frame.key[i]) || existing.state !== 'challenged') return null;
      if (now - existing.lastReplyAt < JOIN_LIMITS.resendMs) return null;
      existing.lastReplyAt = now;
      return { to: from, frame: { kind: 'join-challenge', planter: from, session, nonce: existing.challenge } };
    }
    if (this.sessions.size >= JOIN_LIMITS.maxPending) return null;
    if ([...this.sessions.values()].filter(r => r.planterId === frame.planterId).length >= JOIN_LIMITS.maxPerPlanter) return null;
    if (this.starts.length >= JOIN_LIMITS.newSessionsPerWindow) return null;
    if (this.lastStartByNode.has(from)) return null;
    const challenge = this.options.random(16);
    this.starts.push(now);
    this.lastStartByNode.set(from, now);
    this.sessions.set(session, {
      session, planterId: frame.planterId, node: from, key: frame.key.slice(), state: 'challenged',
      receivedAt: now, challenge, commit: frame.commit, lastReplyAt: now,
    });
    return { to: from, frame: { kind: 'join-challenge', planter: from, session, nonce: challenge } };
  }

  private onReveal(frame: Extract<JoinFrame, { kind: 'join-reveal' }>, from: number): JoinReply | null {
    if (frame.boss !== this.self.node) return null;
    const request = this.sessions.get(frame.session);
    if (!request || request.node !== from) return null;
    if (request.state === 'allowed') return this.allowReply(request);
    if (request.state !== 'challenged') return null;
    if (!joinCommitMatches(this.context(request), frame.nonce, request.commit)) {
      // The planter cannot have made this commitment honestly. Drop the session.
      this.sessions.delete(request.session);
      return null;
    }
    request.code = joinCode(this.context(request), frame.nonce, request.challenge);
    request.state = 'ready';
    return null;
  }

  /** The boss's explicit tap. Returns the request to pin, or null if it expired or is not ready. */
  allow(session: string): JoinRequest | null {
    this.sweep();
    const request = this.sessions.get(session);
    if (!request || request.state !== 'ready') return null;
    request.state = 'allowed';
    // Siblings claiming the same planter or radio are no longer meaningful.
    for (const other of this.sessions.values()) {
      if (other !== request && (other.planterId === request.planterId || other.node === request.node)) {
        this.sessions.delete(other.session);
      }
    }
    return request;
  }

  decline(session: string) {
    this.sessions.delete(session);
  }

  allowReply(request: JoinRequest): JoinReply {
    return { to: request.node, frame: { kind: 'join-allow', session: request.session, planterId: request.planterId } };
  }

  /** The planter acknowledged with an authenticated message; the session is finished. */
  finish(node: number) {
    for (const r of this.sessions.values()) if (r.node === node && r.state === 'allowed') this.sessions.delete(r.session);
  }

  /** True while an allow for this radio is still waiting for the planter's answer. */
  isAllowed(node: number) {
    this.sweep();
    return [...this.sessions.values()].some(r => r.node === node && r.state === 'allowed');
  }
}

export type ReplacementKind = 'new' | 'same' | 'replace' | 'conflict';

export interface SavedBinding {
  planterId: string;
  node: number;
  key: Uint8Array;
}

/**
 * What allowing this request would do to what the boss already has. An existing verified radio
 * for the planter is never replaced silently: the UI shows it and asks for a second, explicit tap.
 */
export function joinReplacement(
  saved: readonly SavedBinding[], request: Pick<JoinRequest, 'planterId' | 'node' | 'key'>,
): { kind: ReplacementKind; existing?: SavedBinding } {
  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
  const clash = saved.find(s => s.planterId !== request.planterId && (s.node === request.node || same(s.key, request.key)));
  if (clash) return { kind: 'conflict', existing: clash };
  const mine = saved.find(s => s.planterId === request.planterId);
  if (!mine) return { kind: 'new' };
  if (mine.node === request.node && same(mine.key, request.key)) return { kind: 'same', existing: mine };
  return { kind: 'replace', existing: mine };
}
