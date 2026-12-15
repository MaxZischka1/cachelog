import type { CrewRadioPeer } from '../core/types';
import { parseRadioNodeId, parseRadioPublicKey } from '../mesh/pairing';
import type { RadioPeer } from '../mesh/session';

export interface RosterRadio extends RadioPeer {
  planterId: string;
}

export function bindCrewRadio(current: readonly CrewRadioPeer[], binding: CrewRadioPeer, localId: string): CrewRadioPeer[] {
  const node = parseRadioNodeId(binding.peerId);
  const key = parseRadioPublicKey(binding.peerPublicKey);
  if (node === null || node === parseRadioNodeId(localId) || !key) {
    throw new Error('Enter the planter radio’s node ID and verified public key.');
  }
  const remaining = current.filter(item => item.blockId !== binding.blockId || item.planterId !== binding.planterId);
  const duplicate = remaining.some(item => {
    if (item.blockId !== binding.blockId) return false;
    const existing = parseRadioPublicKey(item.peerPublicKey);
    return parseRadioNodeId(item.peerId) === node || existing?.every((byte, i) => byte === key[i]);
  });
  if (duplicate) throw new Error('That radio already belongs to another planter on this block.');
  return [...remaining, { ...binding, peerId: node.toString(16) }];
}

/** Build the pinned allowlist for this block from the boss’s local roster. */
export function rosterRadios(
  bindings: readonly CrewRadioPeer[], blockId: string | undefined, planterIds: ReadonlySet<string>,
): RosterRadio[] {
  return bindings.flatMap(binding => {
    if (binding.blockId !== blockId || !planterIds.has(binding.planterId)) return [];
    const node = parseRadioNodeId(binding.peerId);
    const key = parseRadioPublicKey(binding.peerPublicKey);
    return node !== null && key ? [{ node, key, planterId: binding.planterId }] : [];
  });
}
