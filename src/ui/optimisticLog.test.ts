import { MemoryStore } from '../db/memoryStore';
import { activeEntries, makeEntry, voidEntry } from '../core/tally';
import type { BagUpEntry, LogEntry } from '../core/types';
import { commitOptimistically, createPendingLog, createWriteQueue, withPending } from './optimisticLog';

const ctx = { blockId: 'b1', day: '2026-12-06', deviceId: 'd1', author: 'Jess', planterId: 'p1' };
const bag = (count: number): BagUpEntry => makeEntry('bagup', { planterId: 'p1', cacheId: 'c1', trees: [{ species: 'Fir', count }] }, ctx);
const trees = (log: LogEntry[]) => activeEntries(log).reduce((n, e) => n + (e.type === 'bagup' ? e.trees[0].count : 0), 0);

describe('withPending', () => {
  it('adds entries the query does not hold yet', () => {
    const a = bag(100);
    const b = bag(200);
    expect(trees(withPending([a], [b]))).toBe(300);
  });

  it('never counts an entry twice once the query has it', () => {
    const a = bag(100);
    const stored = [a];
    const merged = withPending(stored, [a]);
    expect(trees(merged)).toBe(100);
    expect(merged).toBe(stored); // same array back: nothing to re-render for
  });

  it('applies a pending void on top of a stored entry', () => {
    const a = bag(100);
    const v = voidEntry(a, 'oops', { deviceId: 'd1', author: 'Jess' });
    expect(trees(withPending([a], [v]))).toBe(0);
  });

  it('keeps to the block and day it is asked about', () => {
    const a = bag(100);
    const other = makeEntry('bagup', { planterId: 'p1', cacheId: 'c1', trees: [{ species: 'Fir', count: 5 }] }, { ...ctx, blockId: 'b2' });
    expect(withPending([], [a, other], { blockId: 'b1' })).toEqual([a]);
    expect(withPending([], [a], { blockId: 'b1', day: '2026-12-05' })).toEqual([]);
  });
});

describe('createWriteQueue', () => {
  it('runs writes one at a time, in order, and keeps going after a failure', async () => {
    const enqueue = createWriteQueue();
    const order: string[] = [];
    const slow = enqueue(async () => {
      order.push('a start');
      await new Promise((r) => setTimeout(r, 20));
      order.push('a end');
    });
    const bad = enqueue(async () => {
      order.push('b');
      throw new Error('disk full');
    });
    const last = enqueue(async () => void order.push('c'));
    await slow;
    await expect(bad).rejects.toThrow('disk full');
    await last;
    expect(order).toEqual(['a start', 'a end', 'b', 'c']);
  });
});

describe('commitOptimistically', () => {
  it('shows the entry before the write finishes, then keeps it until the reload has landed', async () => {
    jest.useFakeTimers();
    try {
      const pending = createPendingLog();
      const enqueue = createWriteQueue();
      const store = new MemoryStore();
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const saved = jest.fn();
      const e = bag(300);
      const done = commitOptimistically(e, async (x) => { await gate; await store.appendLog([x]); }, saved, pending, enqueue, 1000);
      expect(pending.getSnapshot()).toEqual([e]); // on screen already
      expect(await store.listLog('b1')).toEqual([]); // not stored yet
      release();
      await done;
      expect(saved).toHaveBeenCalledTimes(1);
      expect((await store.listLog('b1')).length).toBe(1);
      expect(pending.getSnapshot()).toEqual([e]);
      jest.advanceTimersByTime(1000);
      expect(pending.getSnapshot()).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('puts the count back and rejects when the write fails', async () => {
    const pending = createPendingLog();
    const seen: number[] = [];
    pending.subscribe(() => seen.push(trees(withPending([], pending.getSnapshot()))));
    const saved = jest.fn();
    const e = bag(300);
    await expect(
      commitOptimistically(e, async () => { throw new Error('database is locked'); }, saved, pending, createWriteQueue()),
    ).rejects.toThrow('database is locked');
    expect(seen).toEqual([300, 0]); // shown at once, then rolled back
    expect(pending.getSnapshot()).toEqual([]);
    expect(saved).not.toHaveBeenCalled();
  });

  it('one failed tap does not undo the taps around it', async () => {
    const pending = createPendingLog();
    const enqueue = createWriteQueue();
    const store = new MemoryStore();
    const [a, b, c] = [bag(100), bag(200), bag(400)];
    const writes = [
      commitOptimistically(a, (x) => store.appendLog([x]), () => {}, pending, enqueue, 0),
      commitOptimistically(b, async () => { throw new Error('nope'); }, () => {}, pending, enqueue, 0),
      commitOptimistically(c, (x) => store.appendLog([x]), () => {}, pending, enqueue, 0),
    ];
    await Promise.allSettled(writes);
    expect(trees(await store.listLog('b1'))).toBe(500);
    expect(trees(withPending(await store.listLog('b1'), pending.getSnapshot()))).toBe(500);
  });
});
