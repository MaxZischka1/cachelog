import { radioReadersFor, readersFor } from '../../core/tally/receipts';
import type { ID, PlanVersion } from '../../core/types';
import { useLog, useRadioDispatches, useSettings } from '../store';

/** Who has confirmed this exact publication: by reading the whole plan, or their assignment by radio. */
export function useConfirmations(blockId: ID | undefined, latest: PlanVersion | null | undefined) {
  const { settings } = useSettings();
  const log = useLog(blockId);
  const dispatches = useRadioDispatches(blockId, latest?.version, latest?.publishedAt);
  const roster = latest?.content.planters ?? [];
  const readers = latest ? readersFor(latest, log.data ?? []) : new Set<ID>();
  const radioReaders = latest
    ? radioReadersFor(latest, [...(settings?.radioAssignmentReceipts ?? []), ...(dispatches.data ?? []).filter((item) => item.status === 'confirmed')])
    : new Set<ID>();
  return {
    loaded: log.data !== undefined,
    roster,
    awaiting: roster.filter(({ id }) => !readers.has(id) && !radioReaders.has(id)),
    assignmentOnly: roster.filter(({ id }) => !readers.has(id) && radioReaders.has(id)),
    fullPlan: roster.filter(({ id }) => readers.has(id)),
  };
}
