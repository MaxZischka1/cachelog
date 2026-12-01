/**
 * Runtime map-file import (Expo). The only file in src/import that touches expo-file-system;
 * everything it calls is pure and tested under Node.
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { LngLat, RasterLayer, VectorLayer } from '../core/types';
import { geotiffToRaster } from './geotiff';
import { fromByteArray } from 'base64-js';
import { renderPdfPage } from '../pdf/PdfRenderer';
import { readGeoPdfFrames, selectGeoPdfFrame } from './geopdf';
import { bestPlantingLayer, geoPdfPolygonLayers, layerToGeoJSON, shortName } from './geopdfFeatures';
import { featuresToPieces, kmlToGeoJSON, normalizeGeoJSON } from './vector';
import { newImportId } from './ids';
import type { ImportResult, MapImportOptions } from './types';
import { extensionOf, layerName, vectorResult } from './helpers';
import { mapBoundsCorners } from './mapBounds';

const MANUAL_PLACEMENT_WARNING = 'Map position and area depend on the coordinates you entered. Check the map against known landmarks before using it in the field.';

async function placeMap(title: string, options: MapImportOptions | undefined, preview: () => Promise<string>): Promise<RasterLayer['corners'] | undefined> {
  if (!options?.placeMap) throw new Error('This map needs the coordinates of its image edges. Add it from the map import screen.');
  const bounds = await options.placeMap(title, preview);
  return bounds && mapBoundsCorners(bounds);
}

function mapFile(id: string, extension: string): File {
  const dir = new Directory(Paths.document, 'maps');
  dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${id}.${extension}`);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.slice().buffer as ArrayBuffer);
}

async function readBytes(uri: string): Promise<ArrayBuffer> {
  const f = new File(uri);
  if (!f.exists) throw new Error(`File not found: ${uri}`);
  return toArrayBuffer(await f.bytes());
}

async function readText(uri: string): Promise<string> {
  const f = new File(uri);
  if (!f.exists) throw new Error(`File not found: ${uri}`);
  return f.text();
}

export async function importMapFile(uri: string, name: string, options?: MapImportOptions): Promise<ImportResult | null> {
  const ext = extensionOf(name) || extensionOf(uri);
  const title = layerName(name || uri);

  switch (ext) {
    case 'tif':
    case 'tiff': {
      const { png, corners, warnings } = await geotiffToRaster(await readBytes(uri));
      const id = newImportId();
      const out = mapFile(id, 'png');
      await out.write(png);
      const layer: RasterLayer = { id, kind: 'raster', name: title, imageUri: out.uri, corners };
      return { kind: 'raster', layer, warnings };
    }
    case 'kml': {
      const geojson = kmlToGeoJSON(await readText(uri));
      return vectorResult(title, geojson);
    }
    case 'geojson':
    case 'json': {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await readText(uri));
      } catch {
        throw new Error('This file is not valid JSON/GeoJSON.');
      }
      return vectorResult(title, normalizeGeoJSON(parsed));
    }
    case 'pdf':
      return importGeoPdf(uri, title, options);
    case 'kmz':
      throw new Error('KMZ (zipped KML) is not supported yet. Unzip it and import the doc.kml inside, or save it as KML from Google Earth.');
    case 'shp':
    case 'zip':
    case 'dbf':
    case 'shx':
      throw new Error('Shapefiles are not supported yet. Convert to GeoJSON or KML first (QGIS: Export > Save Features As…, or ogr2ogr -f GeoJSON out.geojson in.shp).');
    case 'jpg':
    case 'jpeg':
    case 'png': {
      const source = new File(uri);
      if (!source.exists) throw new Error('Could not find the selected image.');
      const corners = await placeMap(title, options, async () => source.uri);
      if (!corners) return null;
      const id = newImportId();
      const out = mapFile(id, ext === 'png' ? 'png' : 'jpg');
      await source.copy(out);
      return { kind: 'raster', layer: { id, kind: 'raster', name: title, imageUri: out.uri, corners }, warnings: [MANUAL_PLACEMENT_WARNING] };
    }
    default:
      throw new Error(`Unsupported file type ".${ext || '?'}". Supported: PDF, JPG, PNG, GeoTIFF, KML, and GeoJSON.`);
  }
}

/**
 * GeoPDF, Avenza-style: read where the map sits, draw the map frame to an image on the phone, and
 * pull the block's shapes out of the PDF's layers so the boss doesn't have to trace them.
 */
async function importGeoPdf(uri: string, title: string, options?: MapImportOptions): Promise<ImportResult | null> {
  const f = new File(uri);
  if (!f.exists) throw new Error(`File not found: ${uri}`);
  const bytes = await f.bytes();
  const { doc, frames } = await readGeoPdfFrames(toArrayBuffer(bytes));
  const totalPages = doc.getPageCount();
  if (!frames.length) {
    if (totalPages === 0) throw new Error('This PDF has no pages.');
    const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
    const page = totalPages > 1 && options?.pickPdfPage ? await options.pickPdfPage(pages, totalPages, false) : 1;
    if (page === undefined) return null;
    if (!Number.isInteger(page) || page < 1 || page > totalPages) throw new Error('Choose a page in this PDF.');
    const name = totalPages > 1 ? `${title} · Page ${page}` : title;
    let rendering: ReturnType<typeof renderPdfPage> | undefined;
    const render = () => (rendering ??= renderPdfPage({ b64: fromByteArray(bytes), page: page - 1 }));
    const corners = await placeMap(name, options, async () => `data:image/jpeg;base64,${(await render()).jpegB64}`);
    if (!corners) return null;
    const rendered = await render();
    const id = newImportId();
    const out = mapFile(id, 'jpg');
    await out.write(rendered.jpegB64, { encoding: 'base64' });
    return { kind: 'raster', layer: { id, kind: 'raster', name, imageUri: out.uri, corners }, warnings: [MANUAL_PLACEMENT_WARNING] };
  }
  const frame = await selectGeoPdfFrame(frames, totalPages, options?.pickPdfPage);
  if (!frame) return null;
  const page = frame.pageIndex + 1;
  const mapTitle = totalPages > 1 ? `${title} · Page ${page}` : title;
  const warnings: string[] = [];

  const [x1, y1, x2, y2] = frame.bbox;
  const rendered = await renderPdfPage({ b64: fromByteArray(bytes), page: frame.pageIndex, crop: [x1, y1, x2, y2] });
  const id = newImportId();
  const out = mapFile(id, 'jpg');
  await out.write(rendered.jpegB64, { encoding: 'base64' });
  const corners = [frame.toLngLat([x1, y2]), frame.toLngLat([x2, y2]), frame.toLngLat([x2, y1]), frame.toLngLat([x1, y1])] as [LngLat, LngLat, LngLat, LngLat];
  if (frame.rotation) warnings.push('This PDF page is rotated; the map is placed correctly but may appear turned.');

  let candidates: ReturnType<typeof geoPdfPolygonLayers> = [];
  try {
    candidates = geoPdfPolygonLayers(doc, frame);
  } catch (e) {
    warnings.push(`Couldn't read the shapes in this PDF (${e instanceof Error ? e.message : String(e)}). Draw the pieces by hand.`);
  }
  const best = bestPlantingLayer(candidates);
  let outline: VectorLayer | null = null;
  let pieces: ReturnType<typeof featuresToPieces> = [];
  if (best) {
    const geojson = layerToGeoJSON(best);
    outline = { id: newImportId(), kind: 'vector', name: `${mapTitle}: ${shortName(best.name)}`, geojson };
    pieces = featuresToPieces(geojson);
  } else if (candidates.length === 0) {
    warnings.push('No block shapes were found in the PDF layers. Draw the pieces on the map instead.');
  }
  return {
    kind: 'geopdf',
    page,
    totalPages,
    layer: { id, kind: 'raster', name: mapTitle, imageUri: out.uri, corners },
    outline,
    pieces,
    candidates: candidates.filter((c) => c.score > -5).map((c) => ({ name: c.name, polygons: c.polygons.length, areaHa: c.areaHa })),
    text: rendered.text,
    warnings,
  };
}
