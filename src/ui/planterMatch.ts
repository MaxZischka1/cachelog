import type { Planter } from '../core/types';

/** The one roster entry whose name is exactly what this phone's owner typed at setup. */
export function matchPlanter(userName: string, planters: Planter[]): Planter | undefined {
  const norm = (s: string) => s.trim().toLowerCase();
  const name = norm(userName);
  if (!name) return undefined;
  const hits = planters.filter((p) => norm(p.name) === name);
  return hits.length === 1 ? hits[0] : undefined;
}
