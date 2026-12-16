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

/** Identity comes from the verified roster. Even two people with identical names stay distinct. */
export const addMembers = (members: readonly Planter[]) => (content: PlanContent) =>
  members.reduce((plan, { id, name }) => upsertPlanter({ id, name })(plan), content);

export function memberLabel(member: Planter, members: readonly Planter[]) {
  const duplicate = members.some(m => m.id !== member.id && m.name.toLowerCase() === member.name.toLowerCase());
  return duplicate ? `${member.name} · ${member.id.slice(0, 8)}` : member.name;
}

/** Return the original object when valid. Never infer an account from a name or transfer an assignment. */
export function reconcileCrew(content: PlanContent, members: readonly Planter[]): PlanContent {
  const roster = new Map(members.map(m => [m.id, m.name]));
  const included = new Set<ID>();
  const planters: Planter[] = [];
  for (const p of content.planters) {
    const name = roster.get(p.id);
    if (!name || included.has(p.id)) continue;
    included.add(p.id);
    planters.push(name === p.name ? p : { id: p.id, name });
  }
  const assignments = content.assignments.filter(a => included.has(a.planterId));
  if (planters.length === content.planters.length && assignments.length === content.assignments.length &&
      planters.every((p, i) => p === content.planters[i])) return content;
  return { ...content, planters, assignments };
}

export function requireVerifiedCrew(content: PlanContent, members: readonly Planter[]) {
  if (content !== reconcileCrew(content, members)) {
    throw new Error('This plan has outdated crew details. Open Crew and review the roster before sending.');
  }
}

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
