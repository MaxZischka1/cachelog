/**
 * Signing out is quick, but signing back in needs signal. A planter who signs out in the block
 * cannot see their counts until they are back in coverage, so the app says what has not been
 * sent yet before it signs out.
 */
import { unsentCount } from './countSync';
import type { Store } from './store';

export type UnsentWork = { entries: number; plans: number };

/** Entries a planter phone owes the crew boss, and plans a crew boss phone has not published yet. */
export async function unsentWork(store: Store): Promise<UnsentWork> {
  const settings = await store.getSettings();
  const plans = settings?.role === 'crew-boss' ? (await store.pendingPlans()).length : 0;
  let entries = 0;
  for (const { id } of await store.listBlocks()) entries += await unsentCount(store, id) ?? 0;
  return { entries, plans };
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const AFTER = 'They stay saved on this phone, but signing back in needs signal. Until then you cannot see your counts or log trees here.';

/** The confirmation shown before signing out. `null` means the phone could not be checked. */
export function signOutWarning(work: UnsentWork | null): { title: string; message: string } {
  if (!work) return { title: 'Sign out?', message: 'Anything not sent yet stays saved on this phone, but signing back in needs signal. Until then you cannot see your counts or log trees here.' };
  const parts = [
    work.entries ? count(work.entries, 'entry', 'entries') : '',
    work.plans ? count(work.plans, 'plan', 'plans') : '',
  ].filter(Boolean);
  if (!parts.length) return { title: 'Sign out?', message: 'Everything on this phone has been sent. Signing back in needs signal, so sign out only where you can sign in again.' };
  const total = work.entries + work.plans;
  return { title: 'Sign out with unsent work?',
    message: `${parts.join(' and ')} on this phone ${total === 1 ? 'has' : 'have'} not been sent yet. ${AFTER}` };
}
