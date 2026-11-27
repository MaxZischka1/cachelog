import type { LogEntry, PlanVersion } from '../types';
import { activeEntries } from './log';

/** Human confirmations for this exact publication, counted once per planter. */
export function readersFor(version: PlanVersion, entries: LogEntry[]): Set<string> {
  const readers = new Set<string>();
  for (const entry of activeEntries(entries)) {
    if (entry.type === 'plan-read' && entry.blockId === version.blockId &&
        entry.version === version.version && entry.publishedAt === version.publishedAt) {
      readers.add(entry.planterId);
    }
  }
  return readers;
}
