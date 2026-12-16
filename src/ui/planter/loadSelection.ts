import type { Cache } from '../../core/types';

/** Keep a deliberate choice for a mixed load. A new cache should default to its own stock. */
export function speciesForCache(
  cache: Pick<Cache, 'trees'> | undefined,
  available: readonly string[],
  previous?: string,
): string | undefined {
  const stock = cache?.trees.map((t) => t.species) ?? [];
  if (previous && available.includes(previous) && (!stock.length || stock.includes(previous))) return previous;
  return stock.find((s) => available.includes(s)) ?? available[0];
}
