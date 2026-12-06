/** Planning shortcuts for the crew boss: assign by tapping, add a whole crew at once. */
import { centroid, distanceM } from '../../core/plan';
import type { ID, PlanContent, Piece, Planter, Prescription } from '../../core/types';
import { setAssignment, upsertPlanter } from '../planEdits';

export function nearestCache(content: PlanContent, pieceId: ID): ID | undefined {
  const piece = content.pieces.find((p) => p.id === pieceId);
  if (!piece || piece.polygon.length < 3 || content.caches.length === 0) return undefined;
  const c = centroid(piece.polygon);
  let best: { id: ID; d: number } | undefined;
  for (const cache of content.caches) {
    const d = distanceM(c, cache.position);
    if (!best || d < best.d) best = { id: cache.id, d };
  }
  return best?.id;
}

/** Give a planter a piece (or none). A cache that followed the old piece follows the new one. */
export const assignPiece = (planterId: ID, pieceId: ID | undefined) => (c: PlanContent): PlanContent => {
  const a = c.assignments.find((x) => x.planterId === planterId);
  const followed = !a?.cacheId || (!!a.pieceId && nearestCache(c, a.pieceId) === a.cacheId);
  const cacheId = followed ? (pieceId ? nearestCache(c, pieceId) : undefined) : a?.cacheId;
  return setAssignment(planterId, pieceId, cacheId)(c);
};

export const togglePlanterOnPiece = (planterId: ID, pieceId: ID) => (c: PlanContent): PlanContent => {
  const on = c.assignments.some((a) => a.planterId === planterId && a.pieceId === pieceId);
  return assignPiece(planterId, on ? undefined : pieceId)(c);
};

export const togglePlanterOnCache = (planterId: ID, cacheId: ID) => (c: PlanContent): PlanContent => {
  const a = c.assignments.find((x) => x.planterId === planterId);
  return setAssignment(planterId, a?.pieceId, a?.cacheId === cacheId ? undefined : cacheId)(c);
};

export function parseNames(text: string): string[] {
  return text.split(/[,\n]/).map((n) => n.trim()).filter(Boolean);
}

export const addPlanters = (names: string[], newId: () => ID) => (c: PlanContent): PlanContent => {
  const taken = new Set(c.planters.map((p) => p.name.toLowerCase()));
  return names.reduce((plan, name) => {
    if (taken.has(name.toLowerCase())) return plan;
    taken.add(name.toLowerCase());
    return upsertPlanter({ id: newId(), name })(plan);
  }, c);
};

/** Bring a roster over from another block. Ids are kept: they identify the same person. */
export const copyCrew = (planters: Planter[]) => (c: PlanContent): PlanContent => {
  const ids = new Set(c.planters.map((p) => p.id));
  const names = new Set(c.planters.map((p) => p.name.toLowerCase()));
  return planters
    .filter((p) => !ids.has(p.id) && !names.has(p.name.toLowerCase()))
    .reduce((plan, p) => upsertPlanter(p)(plan), c);
};

export interface CrewRow {
  planter: Planter;
  /** The piece and cache in words, saying what is missing. */
  where: string;
}

/** The roster split so that anyone without a piece or a starting cache comes first. */
export function crewByNeed(content: PlanContent): { needs: CrewRow[]; placed: CrewRow[] } {
  const rows = content.planters.map((planter) => {
    const a = content.assignments.find((x) => x.planterId === planter.id);
    const piece = content.pieces.find((p) => p.id === a?.pieceId)?.name;
    const cache = content.caches.find((c) => c.id === a?.cacheId)?.name;
    // Lower comes first: nothing at all, then no starting cache, then no piece.
    const rank = !piece && !cache ? 0 : !cache ? 1 : !piece ? 2 : 3;
    const where = rank === 0 ? 'Not assigned' : rank === 1 ? `${piece} · no starting cache` : rank === 2 ? `${cache} · no piece` : `${piece} · ${cache}`;
    return { rank, row: { planter, where } };
  });
  return {
    needs: rows.filter((r) => r.rank < 3).sort((a, b) => a.rank - b.rank).map((r) => r.row),
    placed: rows.filter((r) => r.rank === 3).map((r) => r.row),
  };
}

/** The spec a new piece starts with: whatever the most recent specified piece uses. */
export function inheritedPiece(pieces: Piece[]): Prescription | undefined {
  return [...pieces].reverse().find((p) => p.prescription)?.prescription;
}
