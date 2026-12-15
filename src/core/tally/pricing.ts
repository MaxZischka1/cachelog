import type { Block, TallyEntry } from '../types';

/**
 * The tree prices (cents, by species) that value a tally: the prices saved on the entry when it was
 * tallied, else the block's current prices (entries from before prices were saved).
 */
export function tallyPricesCents(entry: Pick<TallyEntry, 'pricesCents'>, block: Pick<Block, 'pricesCents'>): Block['pricesCents'] {
  return entry.pricesCents ?? block.pricesCents;
}

/** Copy of the block's prices to store on a new tally, so later price edits leave it alone. */
export function pricesToSave(block: Pick<Block, 'pricesCents'>): Block['pricesCents'] {
  return { ...block.pricesCents };
}
