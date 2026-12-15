import { sampleBlock } from '../core/plan/testFixtures';
import { makeEntry, makeLogFile, serializeLogFile } from '../core/tally';
import { MemoryStore } from '../db/memoryStore';
import { createArrivals, summarizeArrivals } from './arrivals';
import { batchSummary } from './batchImport';

const block = sampleBlock();
const updates = (author: string, opts: { count?: number; pin?: boolean; blockId?: string } = {}) => {
  const blockId = opts.blockId ?? block.id;
  const ctx = { blockId, day: '2026-05-12', deviceId: `${author}-phone`, author };
  const entries = [makeEntry('bagup', { planterId: author, cacheId: 'c1', trees: [{ species: 'Sx', count: opts.count ?? 300 }] }, ctx)];
  const pins = opts.pin ? [makeEntry('pin', { kind: 'hazard', position: [-122.7, 53.9] }, ctx)] : [];
  return serializeLogFile(makeLogFile(blockId, ctx.deviceId, author, [...entries, ...pins]));
};

async function store() {
  const s = new MemoryStore();
  await s.saveBlock(block);
  return s;
}

/** A store whose writes take a while, like SQLite under load. */
async function slowStore() {
  const s = await store();
  const append = s.appendLog.bind(s);
  s.appendLog = async (entries) => {
    await new Promise((r) => setTimeout(r, 1000));
    await append(entries);
  };
  return s;
}

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 4, 12, 17, 0) }));
afterEach(() => jest.useRealTimers());

describe('crew file arrivals', () => {
  test('a file is saved as soon as it arrives, with nothing to acknowledge first', async () => {
    const s = await store();
    const arrivals = createArrivals();
    const outcome = await arrivals.receive(s, 'Jess.updates.cachelog', updates('Jess', { pin: true }));
    expect(outcome).toEqual({ kind: 'saved', author: 'Jess', blockName: block.name, added: 2, pins: 1 });
    expect(await s.listLog(block.id)).toHaveLength(2);
  });

  test('files minutes apart collect into one running summary', async () => {
    const s = await store();
    const arrivals = createArrivals();
    await arrivals.receive(s, 'a.cachelog', updates('Jess'));
    jest.advanceTimersByTime(7 * 60_000);
    await arrivals.receive(s, 'b.cachelog', updates('Sam'));
    const { items } = arrivals.snapshot();
    expect(items.map((i) => i.name)).toEqual(['b.cachelog', 'a.cachelog']);
    expect(batchSummary(summarizeArrivals(items))).toEqual({ title: 'Updates from 2 people', message: 'Added 2 new entries.' });
  });

  test('a burst of files is saved one at a time and counted correctly', async () => {
    const s = await slowStore();
    const arrivals = createArrivals();
    const jess = updates('Jess');
    const burst = Promise.all([
      arrivals.receive(s, 'a.cachelog', jess),
      arrivals.receive(s, 'a-1.cachelog', jess),
      arrivals.receive(s, 'b.cachelog', updates('Sam')),
    ]);
    expect(arrivals.snapshot().saving).toBe(3);
    await jest.advanceTimersByTimeAsync(3000);
    expect((await burst).map((o) => o.kind === 'saved' && o.added)).toEqual([1, 0, 1]);
    expect(arrivals.snapshot().saving).toBe(0);
    expect(summarizeArrivals(arrivals.snapshot().items)).toEqual({ added: 2, authors: ['Jess', 'Sam'], nothingNew: [], skipped: [] });
  });

  test('a file that was not saved stays listed and does not hold up the next one', async () => {
    const s = await store();
    const arrivals = createArrivals();
    await arrivals.receive(s, 'ben.cachelog', updates('Ben', { blockId: 'elsewhere' }));
    await arrivals.receive(s, 'cut.cachelog', '{"format":"cachelog-log",');
    const append = s.appendLog.bind(s);
    s.appendLog = async () => {
      throw new Error('disk full');
    };
    await arrivals.receive(s, 'full.cachelog', updates('Kai'));
    s.appendLog = append;
    await arrivals.receive(s, 'jess.cachelog', updates('Jess'));
    expect(summarizeArrivals(arrivals.snapshot().items)).toEqual({
      added: 1,
      authors: ['Jess'],
      nothingNew: [],
      skipped: ['ben.cachelog: for a block not on this phone', 'cut.cachelog: could not be read', 'full.cachelog: could not be saved'],
    });
  });

  test('the list survives screens coming and going, and starts again the next day', async () => {
    const s = await store();
    const arrivals = createArrivals();
    const seen: number[] = [];
    const leave = arrivals.subscribe(() => seen.push(arrivals.snapshot().items.length));
    await arrivals.receive(s, 'a.cachelog', updates('Jess'));
    leave();
    const heard = seen.length;
    await arrivals.receive(s, 'b.cachelog', updates('Sam'));
    expect(seen).toHaveLength(heard);
    expect(arrivals.snapshot().items).toHaveLength(2);
    jest.setSystemTime(new Date(2026, 4, 13, 6, 0));
    await arrivals.receive(s, 'c.cachelog', updates('Kai'));
    expect(arrivals.snapshot().items.map((i) => i.name)).toEqual(['c.cachelog']);
  });

  test('a snapshot is stable until something changes', () => {
    const arrivals = createArrivals();
    expect(arrivals.snapshot()).toBe(arrivals.snapshot());
  });
});
