import type { ConfirmedRadioAssignment, PlanContent, PlanVersion } from '../core/types';
import { canonicalJson } from '../core/plan/content';
import { digestFor, scopeFor, type Receipt, type Assignment as MeshAssignment } from '../mesh/codec';

function withoutAssignments(content: PlanContent) {
  const { assignments: _assignments, ...stable } = content;
  return stable;
}

/**
 * Build a radio patch only when this publication changes assignments alone and
 * its predecessor is the recipient's known baseline. Mesh radio never carries map geometry.
 */
export function assignmentFrameFor(
  version: PlanVersion,
  baseline: PlanVersion,
  planterId: string,
): MeshAssignment {
  if (version.blockId !== baseline.blockId || version.parentVersion !== baseline.version ||
      version.version !== baseline.version + 1 ||
      canonicalJson(withoutAssignments(version.content)) !== canonicalJson(withoutAssignments(baseline.content))) {
    throw new Error('Share the full plan file. Radio updates require the next revision with assignment changes only.');
  }
  const assignment = version.content.assignments.find((item) => item.planterId === planterId);
  if (!assignment?.cacheId) throw new Error('This planter needs a piece and cache assignment');
  const oldAssignment = baseline.content.assignments.find((item) => item.planterId === planterId);
  if (oldAssignment?.pieceId === assignment.pieceId && oldAssignment.cacheId === assignment.cacheId) {
    throw new Error('This planter’s assignment did not change in this revision');
  }
  const pieceKnown = baseline.content.pieces.some((piece) => piece.id === assignment.pieceId);
  const cacheKnown = baseline.content.caches.some((cache) => cache.id === assignment.cacheId);
  if (!pieceKnown || !cacheKnown) throw new Error('Assignment references map data absent from the known plan');
  return {
    kind: 'plan',
    scope: scopeFor(version.blockId, planterId, baseline.publishedAt),
    revision: version.version,
    publishedAt: version.publishedAt,
    pieceId: assignment.pieceId,
    cacheId: assignment.cacheId,
  };
}

/** A planter may accept only the next revision and IDs already present in their cached plan. */
export function canAcceptAssignmentFrame(
  frame: MeshAssignment,
  baseline: PlanVersion,
  planterId: string,
): boolean {
  return frame.scope === scopeFor(baseline.blockId, planterId, baseline.publishedAt) &&
    frame.revision === baseline.version + 1 &&
    baseline.content.planters.some((planter) => planter.id === planterId) &&
    baseline.content.pieces.some((piece) => piece.id === frame.pieceId) &&
    baseline.content.caches.some((cache) => cache.id === frame.cacheId);
}

export type DeliveryStatus = 'pending' | 'delivered' | 'confirmed';

export function applyAssignmentReceipt(
  assignment: MeshAssignment,
  status: DeliveryStatus,
  receipt: Receipt,
): DeliveryStatus {
  if (status === 'confirmed' || receipt.scope !== assignment.scope ||
      receipt.revision !== assignment.revision || receipt.digest !== digestFor(assignment)) {
    return status;
  }
  return receipt.kind === 'confirmed' ? 'confirmed' : 'delivered';
}


/** A full plan import supersedes the assignment, even if it replaces the same baseline number. */
export function activeRadioAssignment(
  saved: ConfirmedRadioAssignment | undefined,
  baseline: PlanVersion | null | undefined,
  planterId: string | undefined,
): ConfirmedRadioAssignment | undefined {
  if (saved && baseline && saved.blockId === baseline.blockId && saved.planterId === planterId &&
      saved.baselinePublishedAt === baseline.publishedAt && saved.version === baseline.version + 1 &&
      baseline.content.pieces.some((piece) => piece.id === saved.pieceId) &&
      baseline.content.caches.some((cache) => cache.id === saved.cacheId)) {
    return saved;
  }
}
