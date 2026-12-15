import type { ID, Planter } from '../../core/types';
import { useStoreQuery } from '../store';

/** The most recently published roster from any other block, for starting a new block's crew. */
export function useOtherCrew(blockId: ID | undefined) {
  const q = useStoreQuery(
    async (s) => {
      const blocks = (await s.listBlocks()).filter((b) => b.id !== blockId);
      const found = await Promise.all(blocks.map(async (b) => ({ block: b, latest: await s.getLatestVersion(b.id) })));
      const best = found
        .filter((x) => x.latest && x.latest.content.planters.length > 0)
        .sort((a, b) => b.latest!.publishedAt.localeCompare(a.latest!.publishedAt))[0];
      return best ? { blockName: best.block.name, planters: best.latest!.content.planters as Planter[] } : null;
    },
    [blockId],
  );
  return q.data ?? null;
}
