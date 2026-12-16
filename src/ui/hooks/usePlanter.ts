import { includesPlanter } from '../../core/planterAccess';
import { assignmentFor } from '../../core/plan';
import { activeRadioAssignment } from '../meshAssignment';
import { useBlock, useLatestVersion, useSettings } from '../store';

/** The planter's view of their active block: plan, who they are, their piece and cache. */
export function usePlanterData() {
  const { settings, loading: settingsLoading, update } = useSettings();
  const blockId = settings?.activeBlockId;
  const blockQuery = useBlock(blockId);
  const versionQuery = useLatestVersion(blockId);
  // Queries retain their previous result while refreshing. Never use another block’s plan.
  const block = blockQuery.data?.id === blockId ? blockQuery.data : null;
  const candidate = versionQuery.data?.blockId === blockId ? versionQuery.data : null;
  const unmatched = !!candidate && !includesPlanter(candidate, settings);
  const latest = unmatched ? null : candidate;

  const plan = latest?.content ?? null;
  const planter = plan && settings?.planterId ? plan.planters.find((p) => p.id === settings.planterId) ?? null : null;
  const radioAssignment = activeRadioAssignment(settings?.confirmedRadioAssignment, latest, planter?.id);
  const assignment = plan && planter ? radioAssignment ?? assignmentFor(plan, planter.id) ?? null : null;
  const piece = plan && assignment ? plan.pieces.find((p) => p.id === assignment.pieceId) ?? null : null;
  const cache = plan && assignment?.cacheId ? plan.caches.find((c) => c.id === assignment.cacheId) ?? null : null;

  const loading = settingsLoading || (!!blockId && ((!block && blockQuery.loading) || (!candidate && versionQuery.loading)));
  return { settings, update, unmatched, blockId, block: block ?? null, latest: latest ?? null, plan, planter, assignment, radioAssignment, piece, cache, loading };
}
