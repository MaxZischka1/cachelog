import type { Planter } from '../../core/types';

/** Past this many names, scrolling to yours is slower than typing a few letters. */
const SEARCH_AFTER = 12;

export const needsSearch = (count: number) => count > SEARCH_AFTER;

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function sortByName(planters: readonly Planter[]): Planter[] {
  return [...planters].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function filterByName(planters: readonly Planter[], query: string): Planter[] {
  const wanted = fold(query);
  return planters.filter((p) => fold(p.name).includes(wanted));
}
