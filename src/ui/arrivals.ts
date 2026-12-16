/**
 * Crew files handed to the app by the system (AirDrop, Files, Mail). Each one is saved the moment
 * it arrives and added to a running list for the day, which the /open screen shows instead of one
 * blocking alert per file. A time window would only help files that land within seconds of each
 * other; planters AirDrop minutes apart.
 *
 * The list lives outside React so it survives that screen being mounted again for every file. It is
 * not stored: the entries are in the log, and the list starts empty when the app is restarted.
 */
import { today } from '../core/plan/ids';
import type { Store } from '../core/store';
import { addOutcome, emptyResult, importUpdateText, type BatchResult, type UpdateOutcome } from './batchImport';

export interface Arrival {
  id: number;
  at: string;
  name: string;
  outcome: UpdateOutcome;
}

export interface ArrivalsSnapshot {
  /** Newest first. */
  items: Arrival[];
  /** Files received and still being saved. */
  saving: number;
}

export function summarizeArrivals(items: readonly Arrival[]): BatchResult {
  const result = emptyResult();
  for (const item of [...items].reverse()) addOutcome(result, item.name, item.outcome);
  return result;
}

export function createArrivals() {
  let day = today();
  let nextId = 0;
  let current: ArrivalsSnapshot = { items: [], saving: 0 };
  /** One save at a time: "new entries" is a before/after count, and SQLite transactions don't nest. */
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();

  const set = (next: ArrivalsSnapshot) => {
    current = next;
    listeners.forEach((listener) => listener());
  };

  return {
    snapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    receive(store: Store, name: string, text: string): Promise<UpdateOutcome> {
      set({ ...current, saving: current.saving + 1 });
      const run = queue.then(async () => {
        const outcome = await importUpdateText(store, name, text);
        const now = today();
        const earlier = now === day ? current.items : [];
        day = now;
        const item = { id: ++nextId, at: new Date().toISOString(), name, outcome };
        set({ items: [item, ...earlier], saving: current.saving - 1 });
        return outcome;
      });
      queue = run.catch(() => undefined);
      return run;
    },
  };
}

// Each open store has an independent queue, including in-flight imports during an account switch.
const queues = new WeakMap<Store, ReturnType<typeof createArrivals>>();
export function arrivalsFor(store: Store) {
  let queue = queues.get(store);
  if (!queue) {
    queue = createArrivals();
    queues.set(store, queue);
  }
  return queue;
}
