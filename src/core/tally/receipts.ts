import type { LogEntry, PlanVersion, RadioAssignmentReceipt } from '../types';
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

/** Radio replies acknowledge an assignment, so they stay separate from full-plan receipts. */
export function radioReadersFor(version: PlanVersion, receipts: readonly RadioAssignmentReceipt[]): Set<string> {
  return new Set(receipts
    .filter(receipt => receipt.blockId === version.blockId && receipt.version === version.version &&
      receipt.publishedAt === version.publishedAt)
    .map(receipt => receipt.planterId));
}
