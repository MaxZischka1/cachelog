import { sampleBlock } from '../core/plan/testFixtures';
import { makeEntry, makeLogFile, serializeLogFile } from '../core/tally';
import { MemoryStore } from '../db/memoryStore';
import { batchSummary, importUpdateBatch, type BatchSource } from './batchImport';

const block = sampleBlock();
const source = (author: string, count = 300, blockId = block.id): BatchSource => {
  const ctx = { blockId, day: '2026-05-12', deviceId: `${author}-phone`, author };
  const bag = makeEntry('bagup', { planterId: author, cacheId: 'c1', trees: [{ species: 'Sx', count }] }, ctx);
  const text = serializeLogFile(makeLogFile(blockId, ctx.deviceId, author, [bag]));
  return { name: `${author}.updates.cachelog`, read: async () => text };
};

async function store() {
  const s = new MemoryStore();
  await s.saveBlock(block);
  return s;
}

describe('importUpdateBatch', () => {
  test('adds every crew file and reports one total', async () => {
    const s = await store();
    const r = await importUpdateBatch(s, [source('Jess'), source('Sam')]);
    expect(r).toMatchObject({ added: 2, authors: ['Jess', 'Sam'], nothingNew: [], skipped: [] });
    expect(await s.listLog(block.id)).toHaveLength(2);
  });

  test('the same file twice adds nothing the second time', async () => {
    const s = await store();
    const jess = source('Jess');
    await importUpdateBatch(s, [jess]);
    expect(await importUpdateBatch(s, [jess])).toMatchObject({ added: 0, authors: [], nothingNew: ['Jess'] });
  });

  test('one bad file does not stop the others', async () => {
    const s = await store();
    const broken: BatchSource = { name: 'broken.cachelog', read: async () => '{' };
    const unreadable: BatchSource = { name: 'gone.cachelog', read: async () => { throw new Error('no'); } };
    const map: BatchSource = { name: 'block.pdf', read: async () => { throw new Error('maps are not read'); } };
    const r = await importUpdateBatch(s, [broken, unreadable, map, source('Ben', 100, 'elsewhere'), source('Jess')]);
    expect(r.added).toBe(1);
    expect(r.skipped).toEqual([
      'broken.cachelog: not a crew update, open it by itself',
      'gone.cachelog: could not be read',
      'block.pdf: not a crew update, open it by itself',
      'Ben.updates.cachelog: for a block not on this phone',
    ]);
  });
});

describe('batchSummary', () => {
  test('says what arrived and what did not', () => {
    expect(batchSummary({ added: 5, authors: ['Jess', 'Sam'], nothingNew: ['Kai'], skipped: ['x.cachelog: could not be read'] })).toEqual({
      title: 'Updates from 2 people',
      message: 'Added 5 new entries.\n\nNothing new from Kai.\n\nNot imported:\nx.cachelog: could not be read',
    });
    expect(batchSummary({ added: 0, authors: [], nothingNew: ['Jess'], skipped: [] }).title).toBe('Nothing new');
    expect(batchSummary({ added: 1, authors: ['Jess'], nothingNew: [], skipped: [] })).toEqual({ title: 'Updates from Jess', message: 'Added 1 new entry.' });
  });
});
