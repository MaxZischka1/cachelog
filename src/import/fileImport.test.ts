import { readGeoPdfFrames } from './geopdf';
import { renderPdfPage } from '../pdf/PdfRenderer';
import { importMapFile } from './fileImport';

const mockWrite = jest.fn();
const mockCopy = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///documents' },
  Directory: class { create() {} },
  File: class {
    uri = 'file:///documents/maps/preview.jpg';
    exists = true;
    bytes = async () => Uint8Array.of(1, 2, 3);
    write = (...args: unknown[]) => mockWrite(...args);
    copy = (...args: unknown[]) => mockCopy(...args);
  },
}));
jest.mock('../pdf/PdfRenderer', () => ({ renderPdfPage: jest.fn() }));
jest.mock('./geopdf', () => ({ ...jest.requireActual('./geopdf'), readGeoPdfFrames: jest.fn() }));
jest.mock('./geopdfFeatures', () => ({
  geoPdfPolygonLayers: () => [],
  bestPlantingLayer: () => null,
}));

const bbox = [4, 6, 40, 50] as const;
const pageBox = { x: 0, y: 0, width: 50, height: 60 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(readGeoPdfFrames).mockResolvedValue({
    doc: { getPageCount: () => 3 } as Awaited<ReturnType<typeof readGeoPdfFrames>>['doc'],
    frames: [
      { pageIndex: 0, pageBox, rotation: 0, bbox: [0, 0, 40, 40], toLngLat: ([x, y]) => [-120 + x / 100, 55 + y / 100] },
      { pageIndex: 2, pageBox, rotation: 0, bbox: [...bbox], toLngLat: ([x, y]) => [-122 + x / 100, 53 + y / 100] },
    ],
  });
  jest.mocked(renderPdfPage).mockResolvedValue({ jpegB64: 'test', width: 120, height: 90, text: ['Block 123'] });
});

it('renders the selected PDF page, saves its own map corners, and names it by page', async () => {
  const pickPdfPage = jest.fn(async () => 3);
  const outcome = await importMapFile('file:///maps/block.pdf', 'Block booklet.pdf', { pickPdfPage });
  expect(pickPdfPage).toHaveBeenCalledWith([1, 3], 3);
  expect(renderPdfPage).toHaveBeenCalledWith({ b64: 'AQID', page: 2, crop: [...bbox] });
  expect(mockWrite).toHaveBeenCalledWith('test', { encoding: 'base64' });
  expect(outcome).toMatchObject({
    kind: 'geopdf', page: 3, totalPages: 3,
    layer: {
      name: 'Block booklet · Page 3',
      corners: [[-121.96, 53.5], [-121.6, 53.5], [-121.6, 53.06], [-121.96, 53.06]],
    },
  });
});

it('does not render or write a layer when the page picker is cancelled', async () => {
  const pickPdfPage = async () => undefined;
  expect(await importMapFile('file:///maps/block.pdf', 'Block booklet.pdf', { pickPdfPage })).toBeNull();
  expect(renderPdfPage).not.toHaveBeenCalled();
  expect(mockWrite).not.toHaveBeenCalled();
});

it('uses the selected full page and manual bounds for an ordinary PDF', async () => {
  const original = await readGeoPdfFrames(new ArrayBuffer(0));
  jest.mocked(readGeoPdfFrames).mockResolvedValueOnce({ ...original, frames: [] });
  const pickPdfPage = jest.fn(async () => 2);
  const placeMap = jest.fn(async (_name: string, preview?: () => Promise<string>) => {
    expect(await preview?.()).toBe('data:image/jpeg;base64,test');
    return { west: -122, south: 53, east: -121, north: 54 };
  });
  expect(await importMapFile('file:///map.pdf', 'Map.pdf', { pickPdfPage, placeMap })).toMatchObject({
    kind: 'raster',
    layer: { name: 'Map · Page 2', corners: [[-122, 54], [-121, 54], [-121, 53], [-122, 53]] },
  });
  expect(pickPdfPage).toHaveBeenCalledWith([1, 2, 3], 3, false);
  expect(placeMap).toHaveBeenCalledWith('Map · Page 2', expect.any(Function));
  expect(renderPdfPage).toHaveBeenCalledWith({ b64: 'AQID', page: 1 });
  expect(renderPdfPage).toHaveBeenCalledTimes(1);
});

it('does not save a photo when manual placement is cancelled', async () => {
  const placeMap = jest.fn(async () => undefined);
  expect(await importMapFile('file:///map.png', 'Map.png', { placeMap })).toBeNull();
  expect(placeMap).toHaveBeenCalledWith('Map', expect.any(Function));
  expect(mockCopy).not.toHaveBeenCalled();
});

it('rejects invalid bounds before copying a photo', async () => {
  const placeMap = async () => ({ west: -121, south: 53, east: -122, north: 54 });
  await expect(importMapFile('file:///map.jpg', 'Map.jpg', { placeMap })).rejects.toThrow('West must be less than east');
  expect(mockCopy).not.toHaveBeenCalled();
});

it('copies a registered photo into app storage', async () => {
  const placeMap = async () => ({ west: -122, south: 53, east: -121, north: 54 });
  expect(await importMapFile('file:///map.jpeg', 'Map.jpeg', { placeMap })).toMatchObject({
    kind: 'raster',
    layer: { name: 'Map', imageUri: 'file:///documents/maps/preview.jpg', corners: [[-122, 54], [-121, 54], [-121, 53], [-122, 53]] },
  });
  expect(mockCopy).toHaveBeenCalledTimes(1);
});

it('reports each real stage of a GeoPDF import, and goes quiet while the person chooses a page', async () => {
  const seen: (string | null)[] = [];
  await importMapFile('file:///maps/block.pdf', 'Block booklet.pdf', {
    onProgress: (s) => seen.push(s ? s.label : null),
    pickPdfPage: async () => 3,
  });
  expect(seen).toEqual([
    'Reading the map…',
    null, // choosing a page: nothing is running
    'Drawing the map…',
    'Reading the shapes…',
  ]);
});

it('never reports a bar position that reaches the end before the import is done', async () => {
  const fractions: number[] = [];
  await importMapFile('file:///maps/block.pdf', 'Block booklet.pdf', {
    onProgress: (s) => s?.fraction !== undefined && fractions.push(s.fraction),
    pickPdfPage: async () => 3,
  });
  expect(fractions.length).toBeGreaterThan(1);
  expect(Math.max(...fractions)).toBeLessThan(1);
  expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
});
