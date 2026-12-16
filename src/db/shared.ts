import { deepEqual } from '../core/plan/content';
import type { Block, ID, PlanVersion } from '../core/types';

export class DuplicateVersionError extends Error {
  constructor(blockId: ID, version: number) {
    super(`Version ${version} already exists for block ${blockId}`);
    this.name = 'DuplicateVersionError';
  }
}

/** Sort used by both stores for listBlocks: oldest first, then by name. */
export function compareBlocks(a: Block, b: Block): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/** Server JSON can reorder keys. Only a different publication for the same version conflicts. */
export function checkIncoming(block: Block, version: PlanVersion, stored?: PlanVersion | null) {
  if (block.id !== version.blockId || block.id !== version.content.blockId) {
    throw new Error('The incoming plan does not belong to this block.');
  }
  if (stored && !deepEqual(stored, version)) throw new DuplicateVersionError(block.id, version.version);
}
