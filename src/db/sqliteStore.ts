import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { Store } from '../core/store';
import type { Block, DayString, DeviceSettings, Draft, ID, LogEntry, PlanVersion, RadioBagReceipt, RadioDispatch, RadioDeliveryStatus } from '../core/types';
import { checkIncoming, DuplicateVersionError } from './shared';

/**
 * Schema migrations, applied in order. Index i brings the database from user_version i to i+1.
 * Never edit a shipped migration; append a new one.
 *
 * Every row stores the full object as a JSON blob (`json`) plus the columns we query/sort on.
 */
export const MIGRATIONS: string[] = [
  // 0 -> 1
  `
  CREATE TABLE blocks (
    id         TEXT PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    json       TEXT NOT NULL
  );
  CREATE TABLE drafts (
    block_id   TEXT PRIMARY KEY NOT NULL,
    updated_at TEXT NOT NULL,
    json       TEXT NOT NULL
  );
  CREATE TABLE versions (
    block_id     TEXT NOT NULL,
    version      INTEGER NOT NULL,
    published_at TEXT NOT NULL,
    json         TEXT NOT NULL,
    PRIMARY KEY (block_id, version)
  );
  CREATE TABLE log (
    seq        INTEGER PRIMARY KEY AUTOINCREMENT,
    id         TEXT NOT NULL UNIQUE,
    block_id   TEXT NOT NULL,
    day        TEXT NOT NULL,
    type       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    json       TEXT NOT NULL
  );
  CREATE INDEX log_block_day_created ON log (block_id, day, created_at, seq);
  CREATE INDEX log_block_created ON log (block_id, created_at, seq);
  CREATE TABLE settings (
    key  TEXT PRIMARY KEY NOT NULL,
    json TEXT NOT NULL
  );
  `,
  // 1 -> 2
  `
  CREATE TABLE radio_dispatches (
    block_id     TEXT NOT NULL,
    planter_id   TEXT NOT NULL,
    version      INTEGER NOT NULL,
    published_at TEXT NOT NULL,
    node         INTEGER NOT NULL,
    peer_key     TEXT NOT NULL,
    scope        TEXT NOT NULL,
    digest       TEXT NOT NULL,
    status       INTEGER NOT NULL,
    PRIMARY KEY (block_id, planter_id)
  );
  `,
  // 2 -> 3
  `
  CREATE TABLE radio_bag_receipts (
    block_id   TEXT NOT NULL,
    planter_id TEXT NOT NULL,
    entry_id   TEXT NOT NULL,
    digest     TEXT NOT NULL,
    PRIMARY KEY (block_id, planter_id, entry_id, digest)
  );
  `,
  // 3 -> 4. Existing local and imported plans stay private until explicitly queued.
  `
  ALTER TABLE versions ADD COLUMN pending INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX queued_plans ON versions(block_id, version) WHERE pending = 1;
  CREATE TABLE sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
];

type JsonRow = { json: string };
type DispatchRow = Omit<RadioDispatch, 'status'> & { status: number };
const RADIO_STATES = ['pending', 'delivered', 'confirmed'] as const;

function identityFor(dispatch: RadioDispatch) {
  return [dispatch.blockId, dispatch.planterId, dispatch.version, dispatch.publishedAt,
    dispatch.node, dispatch.peerKeyHex, dispatch.scope, dispatch.digest] as const;
}

function parse<T>(row: JsonRow | null): T | null {
  return row ? (JSON.parse(row.json) as T) : null;
}

async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current > MIGRATIONS.length) {
    throw new Error(`Database schema v${current} is newer than this app (v${MIGRATIONS.length}). Update the app.`);
  }
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[v]);
      // PRAGMA cannot take bound parameters; v + 1 is a trusted integer.
      await db.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

// Expo includes unrelated statements in an open transaction on the same connection.
// Serialize store operations per file (including simultaneous opens during remount).
const tails = new Map<string, Promise<void>>();
function schedule<T>(file: string, task: () => Promise<T>): Promise<T> {
  const result = (tails.get(file) ?? Promise.resolve()).then(task);
  const tail = result.then(() => undefined, () => undefined);
  tails.set(file, tail);
  void tail.then(() => { if (tails.get(file) === tail) tails.delete(file); });
  return result;
}

export function openSqliteStore(dbName = 'cachelog.db'): Promise<Store> {
  return schedule(dbName, async () => {
    const db = await openDatabaseAsync(dbName);
    await db.execAsync('PRAGMA journal_mode = WAL;');
    await migrate(db);
    // Internal calls retain the raw receiver so one transaction never waits on itself.
    return new Proxy(new SqliteStore(db), {
      get(target, key) {
        const method = Reflect.get(target, key);
        if (typeof method !== 'function' || Object.prototype.hasOwnProperty.call(target, key)) return method;
        return (...args: unknown[]) => schedule(dbName, () => method.apply(target, args));
      },
    });
  });
}

class SqliteStore implements Store {
  constructor(private readonly db: SQLiteDatabase) {}

  // ---- blocks

  async listBlocks(): Promise<Block[]> {
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM blocks ORDER BY created_at, name');
    return rows.map((r) => JSON.parse(r.json) as Block);
  }

  async getBlock(id: ID): Promise<Block | null> {
    return parse<Block>(await this.db.getFirstAsync<JsonRow>('SELECT json FROM blocks WHERE id = ?', [id]));
  }

  async saveBlock(block: Block): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO blocks (id, name, created_at, json) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, created_at = excluded.created_at, json = excluded.json`,
      [block.id, block.name, block.createdAt, JSON.stringify(block)],
    );
  }

  /** Removes the block with its draft, versions and log. */
  async deleteBlock(id: ID): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM sync_state WHERE instr(key, ?) = 1', [`block:${id}:`]);
      await this.db.runAsync('DELETE FROM log WHERE block_id = ?', [id]);
      await this.db.runAsync('DELETE FROM versions WHERE block_id = ?', [id]);
      await this.db.runAsync('DELETE FROM radio_dispatches WHERE block_id = ?', [id]);
      await this.db.runAsync('DELETE FROM radio_bag_receipts WHERE block_id = ?', [id]);
      await this.db.runAsync('DELETE FROM drafts WHERE block_id = ?', [id]);
      await this.db.runAsync('DELETE FROM blocks WHERE id = ?', [id]);
    });
  }

  // ---- draft

  async getDraft(blockId: ID): Promise<Draft | null> {
    return parse<Draft>(await this.db.getFirstAsync<JsonRow>('SELECT json FROM drafts WHERE block_id = ?', [blockId]));
  }

  async saveDraft(draft: Draft): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO drafts (block_id, updated_at, json) VALUES (?, ?, ?)
       ON CONFLICT(block_id) DO UPDATE SET updated_at = excluded.updated_at, json = excluded.json`,
      [draft.blockId, draft.updatedAt, JSON.stringify(draft)],
    );
  }

  async deleteDraft(blockId: ID): Promise<void> {
    await this.db.runAsync('DELETE FROM drafts WHERE block_id = ?', [blockId]);
  }

  // ---- versions

  async listVersions(blockId: ID): Promise<PlanVersion[]> {
    const rows = await this.db.getAllAsync<JsonRow>('SELECT json FROM versions WHERE block_id = ? ORDER BY version', [blockId]);
    return rows.map((r) => JSON.parse(r.json) as PlanVersion);
  }

  async getVersion(blockId: ID, version: number): Promise<PlanVersion | null> {
    return parse<PlanVersion>(
      await this.db.getFirstAsync<JsonRow>('SELECT json FROM versions WHERE block_id = ? AND version = ?', [blockId, version]),
    );
  }

  async getLatestVersion(blockId: ID): Promise<PlanVersion | null> {
    return parse<PlanVersion>(
      await this.db.getFirstAsync<JsonRow>('SELECT json FROM versions WHERE block_id = ? ORDER BY version DESC LIMIT 1', [blockId]),
    );
  }

  async addVersion(v: PlanVersion, queue = false): Promise<void> {
    const insert = async () => {
      const res = await this.db.runAsync(
        'INSERT OR IGNORE INTO versions (block_id, version, published_at, json, pending) VALUES (?, ?, ?, ?, ?)',
        [v.blockId, v.version, v.publishedAt, JSON.stringify(v), queue ? 1 : 0],
      );
      if (res.changes === 0) throw new DuplicateVersionError(v.blockId, v.version);
      if (queue) await this.snapshot(v.blockId, v.version);
    };
    if (queue) await this.db.withTransactionAsync(insert);
    else await insert();
  }

  private async snapshot(blockId: ID, version: number) {
    const block = await this.getBlock(blockId);
    if (!block) throw new Error('The block no longer exists.');
    await this.db.runAsync('INSERT OR IGNORE INTO sync_state (key, value) VALUES (?, ?)',
      [`block:${blockId}:publish:${version}`, JSON.stringify(block)]);
  }

  async queuePlan(blockId: ID, version: number): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      const res = await this.db.runAsync('UPDATE versions SET pending = 1 WHERE block_id = ? AND version = ?', [blockId, version]);
      if (!res.changes) throw new Error('The plan version no longer exists.');
      await this.snapshot(blockId, version);
    });
  }

  async pendingPlans() {
    return this.db.getAllAsync<{ blockId: ID; version: number }>(
      'SELECT block_id AS blockId, version FROM versions WHERE pending = 1 ORDER BY block_id, version');
  }

  async finishPlan(blockId: ID, version: number) {
    await this.db.runAsync('UPDATE versions SET pending = 0 WHERE block_id = ? AND version = ?', [blockId, version]);
  }

  async receivePlan(block: Block, v: PlanVersion): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      const existing = await this.getVersion(block.id, v.version);
      checkIncoming(block, v, existing);
      const latest = await this.getLatestVersion(block.id);
      if (!latest || latest.version <= v.version) await this.saveBlock(block);
      if (!existing) await this.addVersion(v);
    });
  }

  async syncKeys(prefix: string) {
    const rows = await this.db.getAllAsync<{ key: string }>('SELECT key FROM sync_state WHERE instr(key, ?) = 1 ORDER BY key', [prefix]);
    return rows.map(row => row.key);
  }

  async syncGet(key: string) {
    const row = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]);
    return row?.value ?? null;
  }

  async syncSet(key: string, value: string) {
    await this.db.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value]);
  }

  // ---- log

  async appendLog(entries: LogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.db.withTransactionAsync(async () => {
      for (const e of entries) {
        await this.db.runAsync(
          'INSERT OR IGNORE INTO log (id, block_id, day, type, created_at, json) VALUES (?, ?, ?, ?, ?, ?)',
          [e.id, e.blockId, e.day, e.type, e.createdAt, JSON.stringify(e)],
        );
      }
    });
  }

  async getLogEntry(id: ID): Promise<LogEntry | null> {
    return parse<LogEntry>(await this.db.getFirstAsync<JsonRow>('SELECT json FROM log WHERE id = ?', [id]));
  }

  async listLog(blockId: ID, day?: DayString): Promise<LogEntry[]> {
    const rows =
      day === undefined
        ? await this.db.getAllAsync<JsonRow>('SELECT json FROM log WHERE block_id = ? ORDER BY created_at, seq', [blockId])
        : await this.db.getAllAsync<JsonRow>('SELECT json FROM log WHERE block_id = ? AND day = ? ORDER BY created_at, seq', [
            blockId,
            day,
          ]);
    return rows.map((r) => JSON.parse(r.json) as LogEntry);
  }

  async listRadioDispatches(blockId: ID, version: number, publishedAt: string): Promise<RadioDispatch[]> {
    const rows = await this.db.getAllAsync<DispatchRow>(
      `SELECT block_id AS blockId, planter_id AS planterId, version, published_at AS publishedAt,
              node, peer_key AS peerKeyHex, scope, digest, status
       FROM radio_dispatches WHERE block_id = ? AND version = ? AND published_at = ?`,
      [blockId, version, publishedAt],
    );
    return rows.map(row => ({ ...row, status: RADIO_STATES[row.status] }));
  }

  async queueRadioDispatch(dispatch: RadioDispatch): Promise<boolean> {
    const result = await this.db.runAsync(
      `INSERT INTO radio_dispatches
         (block_id, planter_id, version, published_at, node, peer_key, scope, digest, status)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, 0
       WHERE EXISTS (
         SELECT 1 FROM versions WHERE block_id = ? AND version = ? AND published_at = ?
           AND version = (SELECT MAX(version) FROM versions WHERE block_id = ?)
       )
       ON CONFLICT (block_id, planter_id) DO UPDATE SET
         version = excluded.version, published_at = excluded.published_at,
         node = excluded.node, peer_key = excluded.peer_key, scope = excluded.scope, digest = excluded.digest,
         status = CASE WHEN radio_dispatches.version = excluded.version
                            AND radio_dispatches.published_at = excluded.published_at
                            AND radio_dispatches.node = excluded.node AND radio_dispatches.peer_key = excluded.peer_key
                            AND radio_dispatches.scope = excluded.scope AND radio_dispatches.digest = excluded.digest
                       THEN radio_dispatches.status ELSE 0 END
       WHERE radio_dispatches.status <> 2 OR radio_dispatches.version <> excluded.version
          OR radio_dispatches.published_at <> excluded.published_at`,
      [...identityFor(dispatch), dispatch.blockId, dispatch.version, dispatch.publishedAt, dispatch.blockId],
    );
    return result.changes > 0;
  }

  async advanceRadioDispatch(dispatch: RadioDispatch, status: Exclude<RadioDeliveryStatus, 'pending'>): Promise<boolean> {
    const rank = RADIO_STATES.indexOf(status);
    const result = await this.db.runAsync(
      `UPDATE radio_dispatches SET status = ?
       WHERE block_id = ? AND planter_id = ? AND version = ? AND published_at = ?
         AND node = ? AND peer_key = ? AND scope = ? AND digest = ? AND status < ?
         AND EXISTS (
           SELECT 1 FROM versions WHERE block_id = ? AND version = ? AND published_at = ?
             AND version = (SELECT MAX(version) FROM versions WHERE block_id = ?)
         )`,
      [rank, ...identityFor(dispatch), rank, dispatch.blockId, dispatch.version, dispatch.publishedAt, dispatch.blockId],
    );
    return result.changes > 0;
  }

  async listRadioBagReceipts(blockId: ID, planterId: ID): Promise<RadioBagReceipt[]> {
    return this.db.getAllAsync<RadioBagReceipt>(
      `SELECT block_id AS blockId, planter_id AS planterId, entry_id AS entryId, digest
       FROM radio_bag_receipts WHERE block_id = ? AND planter_id = ?`,
      [blockId, planterId],
    );
  }

  async saveRadioBagReceipt(receipt: RadioBagReceipt): Promise<boolean> {
    const result = await this.db.runAsync(
      `INSERT OR IGNORE INTO radio_bag_receipts (block_id, planter_id, entry_id, digest)
       SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM log WHERE id = ? AND block_id = ?)`,
      [receipt.blockId, receipt.planterId, receipt.entryId, receipt.digest, receipt.entryId, receipt.blockId],
    );
    return result.changes > 0;
  }

  // ---- settings

  async getSettings(): Promise<DeviceSettings | null> {
    return parse<DeviceSettings>(await this.db.getFirstAsync<JsonRow>("SELECT json FROM settings WHERE key = 'device'"));
  }

  async saveSettings(s: DeviceSettings): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO settings (key, json) VALUES ('device', ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json`,
      [JSON.stringify(s)],
    );
  }
}
