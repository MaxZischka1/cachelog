/// <reference types="node" />
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { runStoreContract } from './storeContract';
import { MIGRATIONS, openSqliteStore } from './sqliteStore';

// Use real SQLite on Node 22.13+ through a thin stand-in for Expo's native connection.
const mockDatabases = new Map<string, DatabaseSync>();
jest.mock('expo-sqlite', () => ({
  async openDatabaseAsync(name: string) {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
    const db = mockDatabases.get(name) ?? new DatabaseSync(':memory:');
    mockDatabases.set(name, db);
    return {
      execAsync: async (sql: string) => db.exec(sql),
      runAsync: async (sql: string, args: SQLInputValue[] = []) => db.prepare(sql).run(...args),
      getFirstAsync: async (sql: string, args: SQLInputValue[] = []) => db.prepare(sql).get(...args) ?? null,
      getAllAsync: async (sql: string, args: SQLInputValue[] = []) => db.prepare(sql).all(...args),
      async withTransactionAsync(work: () => Promise<void>) {
        db.exec('BEGIN');
        try {
          await work();
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      },
    };
  },
}));

const sqlite = process.getBuiltinModule?.('node:sqlite') as typeof import('node:sqlite') | undefined;
(sqlite ? describe : describe.skip)('SQLite storage', () => {
  afterEach(() => {
    for (const db of mockDatabases.values()) db.close();
    mockDatabases.clear();
  });

  runStoreContract('SqliteStore', () => openSqliteStore());

  test('upgrade preserves existing versions and queues only explicit publications across restarts', async () => {
    const db = new sqlite!.DatabaseSync(':memory:');
    mockDatabases.set('cachelog.db', db);
    for (const migration of MIGRATIONS.slice(0, 3)) db.exec(migration);
    db.exec("PRAGMA user_version = 3; INSERT INTO blocks VALUES ('a', 'A', 'now', '{\"id\":\"a\"}'); INSERT INTO versions VALUES ('a', 1, 'now', '{}')");
    const store = await openSqliteStore();
    expect(await store.pendingPlans()).toEqual([]);
    await store.queuePlan('a', 1);
    await store.syncSet('block:a:cursor', '99');
    const reopened = await openSqliteStore();
    expect(await reopened.pendingPlans()).toEqual([{ blockId: 'a', version: 1 }]);
    expect(await reopened.syncGet('block:a:cursor')).toBe('99');
  });
});
