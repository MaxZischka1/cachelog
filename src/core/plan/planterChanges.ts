import type { PlanContent, PlanChange, ID } from '../types';
import { diffPlans } from './diff';

/** Changes a planter needs at their piece or cache, plus shared hazards and crew notes. */
export function planterChanges(before: PlanContent, after: PlanContent, planterId: ID): PlanChange[] {
  const places = new Set<ID>();
  for (const plan of [before, after]) {
    for (const assignment of plan.assignments) {
      if (assignment.planterId !== planterId) continue;
      if (assignment.pieceId) places.add(assignment.pieceId);
      if (assignment.cacheId) places.add(assignment.cacheId);
    }
  }
  return diffPlans(before, after).filter(({ kind, ids }) => {
    if (kind.startsWith('hazard-') || kind.startsWith('sketch-') || kind === 'notes-changed' || kind === 'day-changed') return true;
    if (kind.startsWith('assignment-') || kind.startsWith('planter-')) return ids[0] === planterId;
    return ids.some((id) => places.has(id));
  });
}
