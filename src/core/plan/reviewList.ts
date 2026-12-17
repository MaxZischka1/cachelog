import type { ID, PlanChange, PlanContent } from '../types';
import { assignmentFor } from './content';

export interface CrewLine {
  planterId: ID;
  name: string;
  /** "Piece 1, Cache 1", or "Not placed yet". */
  where: string;
  /** New to this plan, or placed somewhere else than in the last plan. */
  changed: boolean;
}

/**
 * Who goes where on the plan being sent, one line per planter in roster order, so the boss checks
 * people rather than reading a change log.
 */
export function crewLines(content: PlanContent, last: PlanContent | null): CrewLine[] {
  const pieceName = new Map(content.pieces.map((p) => [p.id, p.name]));
  const cacheName = new Map(content.caches.map((c) => [c.id, c.name]));
  return content.planters.map((p) => {
    const a = assignmentFor(content, p.id);
    const parts = [a?.pieceId && pieceName.get(a.pieceId), a?.cacheId && cacheName.get(a.cacheId)].filter((x): x is string => !!x);
    const before = last ? assignmentFor(last, p.id) : undefined;
    const known = !!last?.planters.some((x) => x.id === p.id);
    const changed = !last || !known || before?.pieceId !== a?.pieceId || before?.cacheId !== a?.cacheId;
    return { planterId: p.id, name: p.name, where: parts.length ? parts.join(', ') : 'Not placed yet', changed };
  });
}

/** Changes that the crew list does not already show. */
export function otherChanges(changes: PlanChange[]): PlanChange[] {
  return changes.filter((c) => !c.kind.startsWith('assignment-'));
}

/**
 * Notes copied from the last plan onto a draft for another day. They are shown as a hint rather
 * than sent again without anyone deciding to.
 */
export function carriedNotes(content: PlanContent, last: PlanContent | null): string | undefined {
  if (!last?.notes || content.notes !== last.notes || content.day === last.day) return undefined;
  return last.notes;
}
