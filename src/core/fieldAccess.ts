import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import type { Directory } from './account';
import type { DeviceSettings } from './types';
import { newId } from './plan/ids';

export type Membership = NonNullable<Directory['membership']>;
export const offlineWindow = (role: Membership['role']) => (role === 'crew-boss' ? 1 : 7) * 86_400_000;

// Approval, assignment and field role are distinct. Admin status grants no field access.
// Local records open whenever the last server answer gave this person a crew and field role.
// Crews can spend days out of coverage, so the age of that answer never locks anyone out of
// counts and plans already on the phone. Online actions are checked again by the server, and a
// server answer that removes the assignment closes the workspace. See `grantFresh` for the
// "check in soon" warning.
export function workspaceFor(id: string, m: Membership | null, _checked?: number) {
  if (!id || !m?.companyId || !m.crewId || !m.name?.trim() || m.status !== 'approved' ||
      !['planter', 'crew-boss'].includes(m.role)) return;
  // Do not reopen payroll, radio or draft data after a change of role or crew.
  // SQLite web has a 64-byte path limit, including journal suffixes.
  return bytesToHex(sha256(JSON.stringify([id, m.companyId, m.crewId, m.role]))).slice(0, 32) + '.db';
}

/** True while the last server check is recent enough that no "reconnect" warning is needed. */
export function grantFresh(m: Pick<Membership, 'role'> | null | undefined, checked: number, now = Date.now()) {
  return !!m && Number.isFinite(checked) && now >= checked && now - checked < offlineWindow(m.role);
}

export function bindIdentity(previous: DeviceSettings | null, id: string, workspaceId: string, member: Membership): DeviceSettings {
  if (previous && (previous.accountId !== id || previous.workspaceId !== workspaceId)) {
    throw new Error('Workspace identity mismatch. Sign in again before opening your records.');
  }
  return {
    ...previous, accountId: id, workspaceId, deviceId: previous?.deviceId ?? newId(),
    userName: member.name, role: member.role, planterId: member.role === 'planter' ? id : undefined,
  };
}
