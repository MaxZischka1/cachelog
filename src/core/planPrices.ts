import { blockForVersion } from './fieldSync';
import type { Store } from './store';
import type { Block, DayString, ID } from './types';

/** Read each day's last publication once per plan refresh, never on a bag-up tap. */
export async function loadPlanPrices(store: Store) {
  const histories = new Map<ID, { block: Block; rates: { day: DayString; pricesCents: Block['pricesCents'] }[] }>();
  for (const block of await store.listBlocks()) {
    const revisions = new Map<DayString, number>();
    // listVersions is in ascending publication order.
    for (const v of await store.listVersions(block.id)) revisions.set(v.content.day, v.version);
    const rates = [];
    for (const day of [...revisions.keys()].sort().reverse()) {
      const snapshot = await blockForVersion(store, block.id, revisions.get(day)!);
      if (snapshot) rates.push({ day, pricesCents: snapshot.pricesCents });
    }
    histories.set(block.id, { block, rates });
  }
  return (id: ID, day: DayString) => {
    const history = histories.get(id);
    if (!history) return undefined;
    const rate = history.rates.find(r => r.day <= day);
    return rate ? { ...history.block, pricesCents: rate.pricesCents } : history.block;
  };
}
