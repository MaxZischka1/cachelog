import { includesPlanter } from '../../core/planterAccess';
import { effectivePlan } from '../../core/effectivePlan';
import { assignmentFor, today } from '../../core/plan';
import { activeRadioAssignment } from '../meshAssignment';
import { blockForVersion, fieldPlan } from '../../core/fieldSync';
import { useStoreQuery, useSettings } from '../store';

/** The planter's view of their active block: plan, who they are, their piece and cache. */
export function usePlanterData() {
  const { settings, loading: settingsLoading, update } = useSettings();
  const blockId = settings?.activeBlockId;
  const day = today();
  const query = useStoreQuery(async store => {
    if (!blockId) return null;
    const versions = await store.listVersions(blockId);
    const version = await fieldPlan(store, blockId, day);
    const withdrawn = !version && !!effectivePlan(versions, day);
    const block = version ? await blockForVersion(store, blockId, version.version) : null;
    const upcoming = !version && versions.some(v => v.content.day > day && includesPlanter(v, settings));
    return { day, blockId, block, version, upcoming, withdrawn };
  }, [blockId, day, settings?.accountId], { ignoreLog: true });
  // Map and plan become visible together. Never combine different blocks, dates or revisions.
  const active = query.data?.day === day && query.data.blockId === blockId ? query.data : null;
  const candidate = active?.version;
  const block = active?.block;
  const upcoming = active?.upcoming ?? false;
  const unmatched = !!active?.withdrawn || (!!candidate && !includesPlanter(candidate, settings));
  const latest = unmatched ? null : candidate ?? null;

  const plan = latest?.content ?? null;
  const planter = plan && settings?.planterId ? plan.planters.find((p) => p.id === settings.planterId) ?? null : null;
  const radioAssignment = activeRadioAssignment(settings?.confirmedRadioAssignment, latest, planter?.id);
  const assignment = plan && planter ? radioAssignment ?? assignmentFor(plan, planter.id) ?? null : null;
  const piece = plan && assignment ? plan.pieces.find((p) => p.id === assignment.pieceId) ?? null : null;
  const cache = plan && assignment?.cacheId ? plan.caches.find((c) => c.id === assignment.cacheId) ?? null : null;

  const loading = settingsLoading || (!!blockId && !active && query.loading);
  return { settings, update, upcoming, unmatched, blockId, block: block ?? null, latest: latest ?? null, plan, planter, assignment, radioAssignment, piece, cache, loading };
}
