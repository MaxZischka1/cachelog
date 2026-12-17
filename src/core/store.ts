import type { Block, DayString, DeviceSettings, Draft, ID, LogEntry, PlanVersion, RadioBagReceipt, RadioDispatch, RadioDeliveryStatus } from './types';

/**
 * Persistence contract. Implemented by:
 *  - src/db/sqliteStore.ts  (app, expo-sqlite)
 *  - src/db/memoryStore.ts  (tests)
 * All methods are async. Returned objects are copies; mutating them does not change the store.
 */
export interface Store {
  // Blocks
  listBlocks(): Promise<Block[]>;
  getBlock(id: ID): Promise<Block | null>;
  saveBlock(block: Block): Promise<void>;
  deleteBlock(id: ID): Promise<void>;

  // Draft (one per block)
  getDraft(blockId: ID): Promise<Draft | null>;
  saveDraft(draft: Draft): Promise<void>;
  deleteDraft(blockId: ID): Promise<void>;

  // Published versions (immutable; addVersion rejects a duplicate version number)
  listVersions(blockId: ID): Promise<PlanVersion[]>; // ascending by version
  getVersion(blockId: ID, version: number): Promise<PlanVersion | null>;
  getLatestVersion(blockId: ID): Promise<PlanVersion | null>;
  /** Set queue when publishing locally. The version and its pending flag commit together. */
  addVersion(v: PlanVersion, queue?: boolean): Promise<void>;
  /** Receive an immutable version without changing drafts or enqueuing it for publication. */
  receivePlan(block: Block, version: PlanVersion): Promise<void>;
  queuePlan(blockId: ID, version: number): Promise<void>;
  pendingPlans(): Promise<{ blockId: ID; version: number }[]>; // ascending per block
  finishPlan(blockId: ID, version: number): Promise<void>;

  // Opaque per-workspace checkpoints. Deleting a block clears its block:<id>: keys.
  syncKeys(prefix: string): Promise<string[]>;
  syncGet(key: string): Promise<string | null>;
  syncSet(key: string, value: string): Promise<void>;

  // Add-only log (appendLog ignores an entry whose id already exists, so re-imports are safe)
  appendLog(entries: LogEntry[]): Promise<void>;
  getLogEntry(id: ID): Promise<LogEntry | null>;
  listLog(blockId: ID, day?: DayString): Promise<LogEntry[]>; // ascending by createdAt

  // Local radio outbox. Only the current publication can be sent or advanced.
  listRadioDispatches(blockId: ID, version: number, publishedAt: string): Promise<RadioDispatch[]>;
  queueRadioDispatch(dispatch: RadioDispatch): Promise<boolean>;
  advanceRadioDispatch(dispatch: RadioDispatch, status: Exclude<RadioDeliveryStatus, 'pending'>): Promise<boolean>;

  listRadioBagReceipts(blockId: ID, planterId: ID): Promise<RadioBagReceipt[]>;
  saveRadioBagReceipt(receipt: RadioBagReceipt): Promise<boolean>;

  // Device settings
  getSettings(): Promise<DeviceSettings | null>;
  saveSettings(s: DeviceSettings): Promise<void>;
}

/** Shared by backup restore and plan delivery. */
export function receivedSnapshotKey(blockId: ID, version: number) {
  return 'block:' + blockId + ':received:' + version;
}
