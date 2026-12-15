import type { Block, PlanVersion, RadioPlanReport } from '../core/types';
import { parseRadioNodeId, parseRadioPublicKey } from '../mesh/pairing';

export interface BossRadio {
  node: number;
  key: Uint8Array;
}

/** The boss radio named in the plan file, or null when it is absent or malformed. Never throws. */
export function bossRadioOf(block: Pick<Block, 'bossRadio'> | null | undefined): BossRadio | null {
  const identity = block?.bossRadio;
  if (!identity || typeof identity.node !== 'string' || typeof identity.publicKey !== 'string') return null;
  const node = parseRadioNodeId(identity.node);
  const key = parseRadioPublicKey(identity.publicKey);
  if (node === null || !key || key.every(b => b === 0)) return null;
  return { node, key };
}

export const bossRadioFields = (node: number, key: Uint8Array) => ({
  node: node.toString(16),
  publicKey: [...key].map(b => b.toString(16).padStart(2, '0')).join(''),
});

/** "7F3A": enough to tell radios apart on a table, never a security claim by itself. */
export const radioLabel = (node: number) => node.toString(16).padStart(8, '0').slice(-4).toUpperCase();

/** Whether the radio's saved boss identity differs from what the plan file now says. */
export function bossRadioChanged(saved: { peerId: string; peerPublicKey: string } | undefined, file: BossRadio): boolean {
  if (!saved) return false;
  const node = parseRadioNodeId(saved.peerId);
  const key = parseRadioPublicKey(saved.peerPublicKey);
  return node !== file.node || !key || key.some((b, i) => b !== file.key[i]);
}

/** Store the newest report per planter and block. Reports never go backwards. */
export function recordPlanReport(
  reports: readonly RadioPlanReport[] | undefined, next: RadioPlanReport,
): RadioPlanReport[] {
  const rest = (reports ?? []).filter(r => r.blockId !== next.blockId || r.planterId !== next.planterId);
  const old = (reports ?? []).find(r => r.blockId === next.blockId && r.planterId === next.planterId);
  const keep = old && (old.version > next.version) ? old : next;
  return [...rest, keep];
}

/**
 * The planter's phone said it holds this exact publication, over an authenticated radio message.
 * That unlocks sending a change against it. It is not a person confirming anything.
 */
export function planterHolds(
  reports: readonly RadioPlanReport[] | undefined, baseline: Pick<PlanVersion, 'blockId' | 'version' | 'publishedAt'>, planterId: string,
): boolean {
  return (reports ?? []).some(r => r.blockId === baseline.blockId && r.planterId === planterId &&
    r.version === baseline.version && r.publishedAt === baseline.publishedAt);
}
