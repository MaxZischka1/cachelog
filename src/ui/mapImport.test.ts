import { MemoryStore } from '../db/memoryStore';
import { importMapFile } from '../import';
import { confirm, promptText } from './alerts';
import { registerMapPlacement } from './mapPlacementController';
import { blockNameFromText, importMapIntoBlock, isMapFileName } from './mapImport';

jest.mock('../import', () => ({ importMapFile: jest.fn() }));
jest.mock('./alerts', () => ({ confirm: jest.fn(), promptText: jest.fn() }));

describe('isMapFileName', () => {
  it('spots map files by extension, even in encoded file URLs', () => {
    expect(isMapFileName('Silv - Planting Prescription AB (11x17)_E642840_01Jun26.pdf')).toBe(true);
    expect(isMapFileName('file:///var/mobile/Inbox/P20_EnRLD_2024%20Blocks.PDF')).toBe(true);
    expect(isMapFileName('ortho.tif')).toBe(true);
    expect(isMapFileName('block.kml')).toBe(true);
    expect(isMapFileName('map-photo.JPEG')).toBe(true);
    expect(isMapFileName('Prescription #14 25% slope.pdf')).toBe(true);
    expect(isMapFileName('file:///var/mobile/Inbox/Map%2Epdf?source=files')).toBe(true);
  });
  it('leaves Blockline files to the plan importer', () => {
    expect(isMapFileName('Block 7 v3.cachelog')).toBe(false);
    expect(isMapFileName('sam-block7.updates.cachelog')).toBe(false);
  });
});

describe('blockNameFromText', () => {
  it('reads the block from an Alberta planting prescription', () => {
    expect(blockNameFromText(['Planting Prescription', 'Block:', 'E642840', 'Gross Block Area (ha): 183.7'], 'file')).toBe('Block E642840');
  });
  it('reads "Block Number" from a herbicide map', () => {
    expect(blockNameFromText(['Block Number:', '0360', 'Opening Number:', '5250930360'], 'file')).toBe('Block 0360');
  });
  it('falls back to a trimmed file name', () => {
    expect(blockNameFromText(['no ids here'], 'Silv - Planting Prescription AB (11x17)_E642840_01Jun26')).toBe('Silv - Planting Prescription AB (11x17…');
  });
});

it('does not create a block when the boss cancels PDF page selection', async () => {
  jest.mocked(importMapFile).mockResolvedValueOnce(null);
  const store = new MemoryStore();
  expect(await importMapIntoBlock(store, null, 'file:///map.pdf', 'map.pdf')).toBeNull();
  expect(await store.listBlocks()).toEqual([]);
});

it('lets the boss correct invalid map coordinates before a block is created', async () => {
  jest.mocked(promptText)
    .mockResolvedValueOnce('-121, , -120, 52')
    .mockResolvedValueOnce('-121, 51, -120, 52');
  jest.mocked(importMapFile).mockImplementationOnce(async (_uri, _name, options) => {
    expect(await options?.placeMap?.('Photo')).toEqual({ west: -121, south: 51, east: -120, north: 52 });
    return {
      kind: 'raster',
      layer: { id: 'photo', kind: 'raster', name: 'Photo', imageUri: 'file:///docs/photo.jpg', corners: [[-121, 52], [-120, 52], [-120, 51], [-121, 51]] },
      warnings: [],
    };
  });
  const store = new MemoryStore();
  expect((await importMapIntoBlock(store, null, 'file:///photo.jpg', 'photo.jpg'))?.block.name).toBe('Photo');
  expect(promptText).toHaveBeenNthCalledWith(2, 'Place Photo', expect.stringContaining('comma-separated'), '-121, , -120, 52');
});

it('leaves the store alone when the map placement dialog is cancelled', async () => {
  const preview = async () => 'file:///photo.jpg';
  const placement = jest.fn(async () => undefined);
  const unregister = registerMapPlacement(placement);
  try {
    jest.mocked(importMapFile).mockImplementationOnce(async (_uri, _name, options) => {
      expect(await options?.placeMap?.('Photo', preview)).toBeUndefined();
      return null;
    });
    const store = new MemoryStore();
    expect(await importMapIntoBlock(store, null, 'file:///photo.jpg', 'photo.jpg')).toBeNull();
    expect(await store.listBlocks()).toEqual([]);
    expect(placement).toHaveBeenCalledWith({ name: 'Photo', block: null, preview });
  } finally {
    unregister();
  }
});

it('keeps found shapes as an outline to trace unless the boss asks to add them as pieces', async () => {
  const ring: [number, number][] = [[-121, 51], [-120, 51], [-120, 52], [-121, 51]];
  jest.mocked(confirm).mockResolvedValueOnce(false);
  jest.mocked(importMapFile).mockResolvedValueOnce({
    kind: 'vector',
    layer: { id: 'kml', kind: 'vector', name: 'Units', geojson: { type: 'FeatureCollection', features: [] } },
    pieces: [{ id: 'p1', name: 'Unit 1', polygon: ring }],
    warnings: [],
  });
  const store = new MemoryStore();
  const out = await importMapIntoBlock(store, null, 'file:///units.kml', 'units.kml');
  expect(out?.piecesAdded).toBeUndefined();
  expect(out?.block.layers.map((l) => l.id)).toEqual(['kml']);
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Found 1 shape'), expect.stringContaining('Draw your pieces over it by hand'), 'Add as pieces', false, 'Draw them myself');
});
