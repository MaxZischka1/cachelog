import type { Store } from '../core/store';
import { checkIncoming, compareBlocks, DuplicateVersionError } from './shared';
import type { Block, DayString, DeviceSettings, Draft, ID, LogEntry, PlanVersion, RadioBagReceipt, RadioDispatch, RadioDeliveryStatus } from '../core/types';

/** All stored data is plain JSON, so a JSON round-trip is a faithful deep copy. */
function copy<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * In-memory Store for tests and previews. Same semantics as the SQLite store:
 *  - everything in/out is deep-copied
 *  - addVersion throws DuplicateVersionError on an existing (blockId, version)
 *  - appendLog ignores entries whose id is already stored (also within one batch)
 *  - listLog is ascending by createdAt, ties in insertion order
 *  - deleteBlock also removes that block's draft, versions and log
 */
export class MemoryStore implements Store {
  private blocks = new Map<ID, Block>();
  private drafts = new Map<ID, Draft>();
  private versions = new Map<ID, Map<number, PlanVersion>>();
  private pending = new Map<string, { blockId: ID; version: number }>();
  private checkpoints = new Map<string, string>();
  private log: LogEntry[] = [];
  private logIds = new Set<ID>();
  private radioDispatches = new Map<string, RadioDispatch>();
  private radioBagReceipts = new Map<string, RadioBagReceipt>();
  private settings: DeviceSettings | null = null;

  async listBlocks(): Promise<Block[]> {
    return [...this.blocks.values()].sort(compareBlocks).map(copy);
  }
  async getBlock(id: ID): Promise<Block | null> {
    const b = this.blocks.get(id);
    return b ? copy(b) : null;
  }
  async saveBlock(block: Block): Promise<void> {
    this.blocks.set(block.id, copy(block));
  }
  async deleteBlock(id: ID): Promise<void> {
    this.blocks.delete(id);
    this.drafts.delete(id);
    this.versions.delete(id);
    for (const [key, item] of this.pending) if (item.blockId === id) this.pending.delete(key);
    for (const key of this.checkpoints.keys()) if (key.startsWith(`block:${id}:`)) this.checkpoints.delete(key);
    for (const [key, dispatch] of this.radioDispatches) {
      if (dispatch.blockId === id) this.radioDispatches.delete(key);
    }
    for (const [key, receipt] of this.radioBagReceipts) {
      if (receipt.blockId === id) this.radioBagReceipts.delete(key);
    }
    this.log = this.log.filter((e) => {
      if (e.blockId !== id) return true;
      this.logIds.delete(e.id);
      return false;
    });
  }

  async getDraft(blockId: ID): Promise<Draft | null> {
    const d = this.drafts.get(blockId);
    return d ? copy(d) : null;
  }
  async saveDraft(draft: Draft): Promise<void> {
    this.drafts.set(draft.blockId, copy(draft));
  }
  async deleteDraft(blockId: ID): Promise<void> {
    this.drafts.delete(blockId);
  }

  async listVersions(blockId: ID): Promise<PlanVersion[]> {
    const m = this.versions.get(blockId);
    if (!m) return [];
    return [...m.values()].sort((a, b) => a.version - b.version).map(copy);
  }
  async getVersion(blockId: ID, version: number): Promise<PlanVersion | null> {
    const v = this.versions.get(blockId)?.get(version);
    return v ? copy(v) : null;
  }
  async getLatestVersion(blockId: ID): Promise<PlanVersion | null> {
    const m = this.versions.get(blockId);
    if (!m || m.size === 0) return null;
    let latest: PlanVersion | null = null;
    for (const v of m.values()) if (!latest || v.version > latest.version) latest = v;
    return latest ? copy(latest) : null;
  }
  async addVersion(v: PlanVersion, queue = false): Promise<void> {
    let m = this.versions.get(v.blockId);
    if (!m) this.versions.set(v.blockId, (m = new Map()));
    if (m.has(v.version)) throw new DuplicateVersionError(v.blockId, v.version);
    if (queue && !this.blocks.has(v.blockId)) throw new Error('The block no longer exists.');
    m.set(v.version, copy(v));
    if (queue) this.enqueue(v.blockId, v.version);
  }

  async receivePlan(block: Block, v: PlanVersion): Promise<void> {
    const versions = this.versions.get(block.id) ?? new Map<number, PlanVersion>();
    const existing = versions.get(v.version);
    checkIncoming(block, v, existing);
    const refresh = ![...versions.keys()].some(n => n > v.version);
    const metadata = refresh ? copy(block) : undefined;
    if (!existing) versions.set(v.version, copy(v));
    this.versions.set(block.id, versions);
    if (metadata) this.blocks.set(block.id, metadata);
  }

  async queuePlan(blockId: ID, version: number): Promise<void> {
    if (!this.versions.get(blockId)?.has(version)) throw new Error('The plan version no longer exists.');
    this.enqueue(blockId, version);
  }

  private enqueue(blockId: ID, version: number) {
    const block = this.blocks.get(blockId);
    if (!block) throw new Error('The block no longer exists.');
    const key = `block:${blockId}:publish:${version}`;
    if (!this.checkpoints.has(key)) this.checkpoints.set(key, JSON.stringify(block));
    this.pending.set(JSON.stringify([blockId, version]), { blockId, version });
  }

  async pendingPlans() {
    return [...this.pending.values()].sort((a, b) =>
      a.blockId === b.blockId ? a.version - b.version : a.blockId < b.blockId ? -1 : 1).map(copy);
  }

  async finishPlan(blockId: ID, version: number): Promise<void> {
    this.pending.delete(JSON.stringify([blockId, version]));
  }

  async syncKeys(prefix: string) {
    return [...this.checkpoints.keys()].filter(key => key.startsWith(prefix)).sort();
  }

  async syncGet(key: string) {
    return this.checkpoints.get(key) ?? null;
  }

  async syncSet(key: string, value: string): Promise<void> {
    this.checkpoints.set(key, value);
  }

  async appendLog(entries: LogEntry[]): Promise<void> {
    for (const e of entries) {
      if (this.logIds.has(e.id)) continue;
      this.logIds.add(e.id);
      this.log.push(copy(e));
    }
  }
  async getLogEntry(id: ID): Promise<LogEntry | null> {
    const entry = this.log.find(item => item.id === id);
    return entry ? copy(entry) : null;
  }

  async listLog(blockId: ID, day?: DayString): Promise<LogEntry[]> {
    return this.log
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.blockId === blockId && (day === undefined || e.day === day))
      .sort((a, b) => (a.e.createdAt < b.e.createdAt ? -1 : a.e.createdAt > b.e.createdAt ? 1 : a.i - b.i))
      .map(({ e }) => copy(e));
  }

  async listRadioDispatches(blockId: ID, version: number, publishedAt: string): Promise<RadioDispatch[]> {
    return [...this.radioDispatches.values()]
      .filter(item => item.blockId === blockId && item.version === version && item.publishedAt === publishedAt)
      .map(copy);
  }

  async queueRadioDispatch(dispatch: RadioDispatch): Promise<boolean> {
    if (!this.isLatestRadioDispatch(dispatch)) return false;
    const key = JSON.stringify([dispatch.blockId, dispatch.planterId]);
    const old = this.radioDispatches.get(key);
    const sameVersion = old?.version === dispatch.version && old.publishedAt === dispatch.publishedAt;
    if (sameVersion && old.status === 'confirmed') return false;
    if (!sameVersion || old.node !== dispatch.node || old.peerKeyHex !== dispatch.peerKeyHex ||
        old.scope !== dispatch.scope || old.digest !== dispatch.digest) {
      this.radioDispatches.set(key, { ...dispatch, status: 'pending' });
    }
    return true;
  }

  async advanceRadioDispatch(dispatch: RadioDispatch, status: Exclude<RadioDeliveryStatus, 'pending'>): Promise<boolean> {
    if (!this.isLatestRadioDispatch(dispatch)) return false;
    const key = JSON.stringify([dispatch.blockId, dispatch.planterId]);
    const old = this.radioDispatches.get(key);
    if (!old || old.version !== dispatch.version || old.publishedAt !== dispatch.publishedAt ||
        old.node !== dispatch.node || old.peerKeyHex !== dispatch.peerKeyHex ||
        old.scope !== dispatch.scope || old.digest !== dispatch.digest || old.status === status || old.status === 'confirmed') return false;
    this.radioDispatches.set(key, { ...old, status });
    return true;
  }

  private isLatestRadioDispatch(dispatch: RadioDispatch): boolean {
    const versions = this.versions.get(dispatch.blockId);
    if (!versions) return false;
    const version = Math.max(...versions.keys());
    return version === dispatch.version && versions.get(version)?.publishedAt === dispatch.publishedAt;
  }

  async listRadioBagReceipts(blockId: ID, planterId: ID): Promise<RadioBagReceipt[]> {
    return [...this.radioBagReceipts.values()].filter(item => item.blockId === blockId && item.planterId === planterId).map(copy);
  }

  async saveRadioBagReceipt(receipt: RadioBagReceipt): Promise<boolean> {
    if (!this.log.some(item => item.id === receipt.entryId && item.blockId === receipt.blockId)) return false;
    const key = JSON.stringify([receipt.blockId, receipt.planterId, receipt.entryId, receipt.digest]);
    if (this.radioBagReceipts.has(key)) return false;
    this.radioBagReceipts.set(key, copy(receipt));
    return true;
  }

  async getSettings(): Promise<DeviceSettings | null> {
    return this.settings ? copy(this.settings) : null;
  }
  async saveSettings(s: DeviceSettings): Promise<void> {
    this.settings = copy(s);
  }
}
