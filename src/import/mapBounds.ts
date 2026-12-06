import type { RasterLayer } from '../core/types';
import type { MapBounds } from './types';

export function mapBoundsCorners({ west, south, east, north }: MapBounds): RasterLayer['corners'] {
  if (![west, south, east, north].every(Number.isFinite)) {
    throw new Error('Enter all four coordinates in decimal degrees.');
  }
  if (west < -180 || east > 180 || south < -85 || north > 85) {
    throw new Error('Longitudes must be within ±180° and latitudes within ±85°.');
  }
  if (west >= east || south >= north || east - west >= 180) {
    throw new Error('West must be less than east, and south must be less than north. Use a local map that does not cross the date line.');
  }
  return [[west, north], [east, north], [east, south], [west, south]];
}

export function parseMapBounds(text: string): MapBounds {
  const parts = text.split(',').map(part => part.trim());
  if (parts.length !== 4 || parts.some(part => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(part))) {
    throw new Error('Enter four comma-separated coordinates in decimal degrees.');
  }
  const [west, south, east, north] = parts.map(Number);
  const bounds = { west, south, east, north };
  mapBoundsCorners(bounds);
  return bounds;
}
