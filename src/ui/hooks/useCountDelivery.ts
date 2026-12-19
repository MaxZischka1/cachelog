import { useEffect, useState } from 'react';
import { unsentCount } from '../../core/countSync';
import type { ID } from '../../core/types';
import { useCloudSync } from '../CloudSync';
import { useStoreContext } from '../store';

import type { Delivery } from '../countDeliveryText';
export { deliveryText, type Delivery } from '../countDeliveryText';

/** Scope asynchronous reads to this workspace, block and revision; never show another block's
 * previous result while a new read is pending. Server receipt is not boss review. */
export function useCountDelivery(blockId: ID | undefined): Delivery | null {
  const { store, logRevision } = useStoreContext();
  const { busy, error, last } = useCloudSync();
  const [result, setResult] = useState<{ store: typeof store; blockId: ID; revision: number; busy: boolean; waiting: number | null }>();
  useEffect(() => {
    if (!blockId) return;
    let live = true;
    unsentCount(store, blockId).then(
      waiting => { if (live) setResult({ store, blockId, revision: logRevision, busy, waiting }); },
      () => { if (live) setResult(undefined); },
    );
    return () => { live = false; };
  }, [store, blockId, logRevision, busy]);
  if (!blockId || result?.store !== store || result.blockId !== blockId || result.revision !== logRevision || result.busy !== busy) return null;
  if (result.waiting === null) return { online: false };
  return { online: true, waiting: result.waiting, sending: busy, paused: !!error, last };
}
