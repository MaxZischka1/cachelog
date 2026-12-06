import { sampleBlock, sampleVersion } from '../core/plan/testFixtures';
import { makePlanFile } from '../core/plan';
import { extractImages, restoreMissingMaps } from './planFileImages';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'local' },
  Directory: class { exists = true; uri = 'local/maps'; },
  File: class {
    uri: string;
    constructor(parent: string | { uri: string }, name?: string) {
      this.uri = typeof parent === 'string' ? parent : parent.uri + '/' + name;
    }
    get exists() { return mockFiles.has(this.uri); }
    create() { mockFiles.set(this.uri, ''); }
    base64() { return mockFiles.get(this.uri); }
    delete() { mockFiles.delete(this.uri); }
    write(data: string) {
      if (data === 'simulated-write-error') throw new Error('disk full');
      mockFiles.set(this.uri, data);
    }
  },
}));

beforeEach(() => mockFiles.clear());

test('reimporting the same plan restores missing rasters without replacing local block changes', async () => {
  const file = makePlanFile(sampleBlock(), sampleVersion());
  const partial = await extractImages(file);
  expect(partial.dropped).toHaveLength(1);
  partial.block.name = 'Local name';
  const complete = { ...file, images: { L1: 'image-data' } };
  const repair = await restoreMissingMaps(complete, partial.block);
  expect(repair?.count).toBe(1);
  expect(repair?.block.name).toBe('Local name');
  expect(await restoreMissingMaps(complete, repair!.block)).toBeNull();
});

test('unchanged image is reused, interrupted replacement leaves prior bytes accessible', async () => {
  const file = { ...makePlanFile(sampleBlock(), sampleVersion()), images: { L1: 'image-data' } };
  const initial = await extractImages(file);
  const reused = await extractImages(file, initial.block);
  expect(reused.block.layers).toEqual(initial.block.layers);
  expect(mockFiles.size).toBe(1);
  const replacement = { ...file, images: { L1: 'simulated-write-error' } };
  await expect(extractImages(replacement, initial.block)).rejects.toThrow('disk full');
  expect([...mockFiles.values()]).toEqual(['image-data']);
});
