import { joinCode, joinCommit, type JoinContext, type JoinFrame } from './join';

export const PLANTER_JOIN = {
  expiresMs: 5 * 60_000,
  retryMs: 10_000,
  maxSends: 8,
} as const;

export type PlanterJoinState = 'requesting' | 'waiting' | 'allowed' | 'expired';

/**
 * Planter side of a join. It accepts exactly one challenge, from the boss radio named in the plan
 * file, so a forged challenge can only make the codes disagree, never choose the code.
 */
export class PlanterJoin {
  private status: PlanterJoinState = 'requesting';
  private bossNonce?: Uint8Array;
  private codeValue?: string;
  private sent = 0;
  private lastSendAt = -Infinity;
  private readonly nonce: Uint8Array;
  readonly commit: string;
  readonly session: string;
  private readonly startedAt: number;

  constructor(private readonly ctx: JoinContext, private readonly options: { now: () => number; random: (n: number) => Uint8Array }) {
    this.nonce = options.random(16);
    this.commit = joinCommit(ctx, this.nonce);
    this.session = this.commit.slice(0, 16);
    this.startedAt = options.now();
  }

  get state(): PlanterJoinState {
    if (this.status !== 'allowed' && this.options.now() - this.startedAt > PLANTER_JOIN.expiresMs) this.status = 'expired';
    return this.status;
  }

  /** Six digits to show once the boss has challenged. */
  get code(): string | undefined {
    return this.codeValue;
  }

  /** The frame to broadcast now, if one is due. Bounded retries; none after allowed or expiry. */
  due(): JoinFrame | null {
    const state = this.state;
    if (state !== 'requesting' && state !== 'waiting') return null;
    const now = this.options.now();
    if (now - this.lastSendAt < PLANTER_JOIN.retryMs || this.sent >= PLANTER_JOIN.maxSends) return null;
    this.lastSendAt = now;
    this.sent++;
    if (state === 'requesting') {
      return { kind: 'join-req', boss: this.ctx.boss.node, scope: this.ctx.scope, planterId: this.ctx.planterId, key: this.ctx.planter.key, commit: this.commit };
    }
    return { kind: 'join-reveal', boss: this.ctx.boss.node, session: this.session, nonce: this.nonce };
  }

  /** Unauthenticated broadcast from the boss radio. Only the first challenge is ever used. */
  onChallenge(frame: Extract<JoinFrame, { kind: 'join-challenge' }>, from: number): JoinFrame | null {
    if (this.state === 'allowed' || this.state === 'expired') return null;
    if (from !== this.ctx.boss.node || frame.planter !== this.ctx.planter.node || frame.session !== this.session) return null;
    if (this.bossNonce) return null;
    this.bossNonce = frame.nonce.slice();
    this.codeValue = joinCode(this.ctx, this.nonce, this.bossNonce);
    this.status = 'waiting';
    // Reveal immediately, then on the retry schedule.
    this.lastSendAt = this.options.now();
    this.sent++;
    return { kind: 'join-reveal', boss: this.ctx.boss.node, session: this.session, nonce: this.nonce };
  }

  /**
   * An allow arrives as a PKI direct message from the boss key in the plan file, so the caller
   * must have checked the radio-reported sender key. Only valid after a challenge was used.
   */
  onAllow(frame: Extract<JoinFrame, { kind: 'join-allow' }>, from: number): boolean {
    if (this.state !== 'waiting' || from !== this.ctx.boss.node) return false;
    if (frame.session !== this.session || frame.planterId !== this.ctx.planterId) return false;
    this.status = 'allowed';
    return true;
  }
}
