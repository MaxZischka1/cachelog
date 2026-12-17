/**
 * Map styling constants and status -> colour mapping. Pure (no RN imports).
 */
import type { PieceStatus } from '../core/types';
import type { TileSource } from './tiles';

/**
 * Basemap style. OpenFreeMap needs no API key. Change here to switch basemap;
 * offline packs are downloaded for this same URL.
 * Alternative: 'https://demotiles.maplibre.org/style.json' (very coarse, world only).
 */
export const BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Satellite imagery basemap. Every decent imagery provider needs a key
 * (e.g. MapTiler 'https://api.maptiler.com/maps/satellite/style.json?key=YOUR_KEY').
 * Not used until a key is configured; also check the provider's terms allow offline packs.
 */
export const SATELLITE_STYLE_URL: string | null = null;

/** Font used for labels. Must exist in the basemap style's glyph server (OpenFreeMap serves Noto Sans). */
export const LABEL_FONT = ['Noto Sans Bold'];

/**
 * Minimal style used if the basemap style cannot be loaded (no signal and no offline pack).
 * Plan overlays still render on a plain background. Glyphs point at the same server so labels
 * work if those glyphs are cached.
 */
export const FALLBACK_STYLE = {
  version: 8 as const,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'cl-bg', type: 'background' as const, paint: { 'background-color': '#E9E6DA' } }],
};

export const OFFLINE_PAD_M = 1000;
export const OFFLINE_MIN_ZOOM = 10;
export const OFFLINE_MAX_ZOOM = 16;

export const COLORS = {
  /** Spruce and Bone: not started is a dark ink outline (no yellow), in progress a spruce outline
   * with a light fill, complete solid blue. Blue against vermillion hazards stays readable with
   * red-green colour blindness. */
  notStartedLine: '#10241F',
  inProgressFill: '#4F8C78',
  inProgressLine: '#1E4D40',
  completeFill: '#1D5A86',
  completeLine: '#0F3A5A',
  highlightHalo: '#FFFFFF',
  cache: '#10241F',
  cacheStroke: '#FFFFFF',
  /** Vermillion is reserved for hazards and danger pins, nothing else on the map. */
  hazardPoint: '#D84315',
  hazardAreaFill: '#D84315',
  hazardAreaLine: '#B8301B',
  vector: '#00B8D4',
  ghost: '#6B6B6B',
  draft: '#E040FB',
  pinDanger: '#B8301B',
  pinRequest: '#9A5B00',
  pinInfo: '#3F4D47',
  labelText: '#10241F',
  labelHalo: '#FFFFFF',
} as const;

export interface PieceStyle {
  fillColor: string;
  fillOpacity: number;
  lineColor: string;
  lineWidth: number;
}

/**
 * not-started: ink outline only; in-progress: spruce outline, light fill; complete: solid blue.
 * Not-started keeps a near-invisible fill so taps inside the piece still hit it.
 */
export function pieceStyle(status: PieceStatus | undefined, highlighted: boolean): PieceStyle {
  const lineWidth = highlighted ? 6 : 3;
  switch (status) {
    case 'complete':
      return { fillColor: COLORS.completeFill, fillOpacity: 0.6, lineColor: COLORS.completeLine, lineWidth };
    case 'in-progress':
      return { fillColor: COLORS.inProgressFill, fillOpacity: 0.3, lineColor: COLORS.inProgressLine, lineWidth };
    default:
      return { fillColor: COLORS.notStartedLine, fillOpacity: 0.01, lineColor: COLORS.notStartedLine, lineWidth };
  }
}

export const CACHE_RADIUS = 11;
export const CACHE_RADIUS_HIGHLIGHT = 16;
export const HAZARD_RADIUS = 9;
export const HAZARD_RADIUS_HIGHLIGHT = 14;

/**
 * Raster basemap for the picture map (Expo Go, web). USGS The National Map "US Topo" tiles: public
 * domain, no key, Web Mercator. Credit "U.S. Geological Survey" (see
 * https://www.usgs.gov/faqs/are-usgs-topographic-maps-copyrighted). Covers the US in full; in
 * Canada the server has nothing past zoom 12, and the map then shows that coarser level.
 * Change here to switch source (any `{z}/{x}/{y}` Web Mercator raster; check its terms first).
 */
export const BASEMAP_TILES: TileSource = {
  id: 'usgs-topo',
  url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
  minZoom: 2,
  maxZoom: 16,
  attribution: 'USGS The National Map',
};

/**
 * Raster basemap for the picture map in Canada: Natural Resources Canada's Canada Base Map,
 * Transportation (CBMT), Web Mercator, geometry layer (roads incl. resource roads, water, built-up
 * areas). Open Government Licence – Canada, which allows copying and use, commercial included, with
 * attribution; caching tiles on the phone for offline use is copying under that licence. The
 * service's finest cached scale is about 1:18,000 (zoom 15); closer views stretch that level, which is
 * still three levels finer than USGS gives in Canada. Source:
 * https://open.canada.ca/data/en/dataset/296de17c-001c-4435-8f9a-f5acab632e85
 */
export const CANADA_BASEMAP_TILES: TileSource = {
  id: 'nrcan-cbmt',
  url: 'https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/CBMT_CBCT_GEOM_3857/MapServer/tile/{z}/{y}/{x}',
  minZoom: 2,
  maxZoom: 15,
  attribution: 'Natural Resources Canada, Open Government Licence – Canada',
};

/**
 * Southern edge of Canada as [longitude, lowest latitude], west to east. Coarse on purpose: it only
 * picks a basemap, and a block within a few km of the border gets a usable map either way.
 */
const CANADA_SOUTH_EDGE: [number, number][] = [
  [-141, 48.3], [-123.3, 48.3], [-123, 49], [-95.2, 49], [-89.5, 48], [-84.5, 46.3], [-82.4, 42], [-79, 42.7],
  [-76.2, 43.6], [-74.7, 45], [-71.5, 45], [-70.2, 45.6], [-69.2, 47.4], [-67.8, 47], [-67.8, 45.1], [-66.9, 44.6], [-52, 44.6],
];

/** True for a point inside Canada, roughly (see CANADA_SOUTH_EDGE). Alaska is left out by longitude. */
export function inCanada([lng, lat]: [number, number]): boolean {
  if (lng < -141 || lng > -52 || lat > 84) return false;
  // The Alaska panhandle, roughly: west of a line from Portland Inlet (-130, 54.6) up past Juneau.
  if (lat >= 54.6 && lat < 60 && lng < -130 - (lat - 54.6) * 0.9) return false;
  for (let i = 1; i < CANADA_SOUTH_EDGE.length; i++) {
    const [x0, y0] = CANADA_SOUTH_EDGE[i - 1];
    const [x1, y1] = CANADA_SOUTH_EDGE[i];
    if (lng >= x0 && lng <= x1) {
      const t = x1 === x0 ? 0 : (lng - x0) / (x1 - x0);
      return lat >= y0 + t * (y1 - y0);
    }
  }
  return false;
}

/** The picture map's basemap for a block centred here: NRCan in Canada, USGS elsewhere. */
export function basemapFor(at: [number, number] | null | undefined): TileSource {
  return at && inCanada(at) ? CANADA_BASEMAP_TILES : BASEMAP_TILES;
}
