import { useEffect, useState } from 'react';
import { unsentCount } from '../../core/countSync';
import type { ID } from '../../core/types';
import { useCloudSync } from '../CloudSync';
import { useStoreContext } from '../store';

export type Delivery =
  /** The block came from a file or radio, so nothing goes online. */
  | { online: false }
  | { online: true; waiting: number; sending: boolean; paused: boolean; last: string };

/**
 * Whether this planter's counts, pins and confirmations for a block have reached the crew boss
 * online. Read from the phone's own send record, so it never claims more than the server confirmed.
 */
export function useCountDelivery(blockId: ID | undefined): Delivery | null {
  const { store, logRevision } = useStoreContext();
  const { busy, error, last } = useCloudSync();
  const [waiting, setWaiting] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!blockId) return;
    let live = true;
    unsentCount(store, blockId).then(n => { if (live) setWaiting(n); }, () => { if (live) setWaiting(undefined); });
    return () => { live = false; };
  }, [store, blockId, logRevision, busy]);
  if (!blockId || waiting === undefined) return null;
  if (waiting === null) return { online: false };
  return { online: true, waiting, sending: busy, paused: !!error, last };
}

/** One plain sentence for the planter. */
export function deliveryText(d: Delivery | null): string {
  if (!d) return '';
  if (!d.online) return 'Saved on this phone. Your crew boss gets it by radio or when you share it as a file.';
  if (!d.waiting) return d.last ? `Your crew boss has everything up to ${d.last}.` : 'Your crew boss has everything so far.';
  const n = `${d.waiting} ${d.waiting === 1 ? 'update' : 'updates'}`;
  if (d.sending) return `Sending ${n} to your crew boss.`;
  return `${n} saved on this phone. They go to your crew boss when you have signal.`;
}
