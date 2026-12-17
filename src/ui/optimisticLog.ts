import { useSyncExternalStore } from 'react';
import type { DayString, ID, LogEntry } from '../core/types';

/**
 * Log entries that are on screen but may not be in the database yet. A tap adds its entry here at
 * once, so the count moves on the same frame; the write follows. A failed write removes the entry
 * again (the count goes back) and the caller says so. Entries are matched by id, so an entry that
 * has reached the database and the query result is never counted twice.
 */
export function createPendingLog() {
  let items: readonly LogEntry[] = [];
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    getSnapshot: () => items,
    add(entries: LogEntry[]) {
      items = [...items, ...entries];
      emit();
    },
    /** After a failed write, at once; after a good one, once every query has had time to reload. */
    remove(ids: ID[]) {
      const drop = new Set(ids);
      const next = items.filter((e) => !drop.has(e.id));
      if (next.length === items.length) return;
      items = next;
      emit();
    },
  };
}

export const pendingLog = createPendingLog();

const workspaces = new WeakMap<object, ReturnType<typeof createPendingLog>>();

export function workspaceLog(store: object) {
  let pending = workspaces.get(store);
  if (!pending) {
    pending = createPendingLog();
    workspaces.set(store, pending);
  }
  return pending;
}

export function usePendingLog(store: object): readonly LogEntry[] {
  const pending = workspaceLog(store);
  return useSyncExternalStore(pending.subscribe, pending.getSnapshot, pending.getSnapshot);
}

/** The queried log plus pending entries it does not hold yet. Returns `log` itself when there is nothing to add. */
export function withPending(log: LogEntry[], pending: readonly LogEntry[], scope?: { blockId?: ID; day?: DayString }): LogEntry[] {
  if (pending.length === 0) return log;
  const mine = pending.filter((e) => (!scope?.blockId || e.blockId === scope.blockId) && (!scope?.day || e.day === scope.day));
  if (mine.length === 0) return log;
  const have = new Set(log.map((e) => e.id));
  const extra = mine.filter((e) => !have.has(e.id));
  return extra.length === 0 ? log : [...log, ...extra];
}

/**
 * Runs writes one after another. SQLite transactions on one connection must not overlap, and a
 * fast planter can tap again before the last write has finished.
 */
export function createWriteQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  };
}

export const logWrites = createWriteQueue();

/** Resolves once every log write started so far has finished. Call before reading the log for a file. */
export const flushLogWrites = () => logWrites(async () => undefined);

/** A saved entry stays in the pending list until the reload that follows has had time to land. */
export const SETTLE_MS = 8000;

/**
 * Shows `entry` now, then writes it. Resolves when it is stored. If the write fails the entry is
 * taken off the screen again before the promise rejects, so the count is never left wrong.
 */
export function commitOptimistically(
  entry: LogEntry,
  write: (entry: LogEntry) => Promise<void>,
  onSaved: () => void,
  pending = pendingLog,
  enqueue = logWrites,
  settleMs = SETTLE_MS,
): Promise<void> {
  pending.add([entry]);
  return enqueue(() => write(entry)).then(
    () => {
      onSaved();
      setTimeout(() => pending.remove([entry.id]), settleMs);
    },
    (e: unknown) => {
      pending.remove([entry.id]);
      throw e;
    },
  );
}
