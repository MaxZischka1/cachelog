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

/**
 * Font used for labels. Must exist in the basemap style's glyph server (OpenFreeMap serves Noto Sans).
 * The app's own faces (Barlow, Big Shoulders) aren't on that server, so the vector map keeps Noto Sans
 * Bold; the picture map (web, Expo Go) draws its words with the app's faces.
 */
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
  /**
   * Pieces, as on the Blockline website's demo map: a piece nobody has started wears its own pale
   * tint, so neighbouring pieces read apart at a glance; in progress turns a deeper spruce; complete
   * is solid blue. Light, then mid, then dark: status reads by lightness as well as hue, and blue
   * against vermillion hazards stays readable with red-green colour blindness.
   */
  pieceLine: '#1E4D40',
  inProgressFill: '#4F8C78',
  inProgressLine: '#1E4D40',
  completeFill: '#1D5A86',
  completeLine: '#0F3A5A',
  /** The selected piece or cache: a flagging-tape edge over a white halo, "this one". */
  highlightLine: '#FF3E8A',
  highlightHalo: '#FFFFFF',
  /** Caches are flagging-tape flags on a dark pole, the way they are marked in the bush. */
  cache: '#FF3E8A',
  cacheStroke: '#10241F',
  cachePole: '#10241F',
  /** Vermillion is reserved for hazards and danger pins, nothing else on the map. */
  hazardPoint: '#D84315',
  hazardAreaFill: '#D84315',
  hazardAreaLine: '#B8301B',
  /** Imported shapes (the block line): a dashed ink line, like the block boundary on a paper map. */
  vector: '#10241F',
  ghost: '#6B6B6B',
  draft: '#E040FB',
  pinDanger: '#B8301B',
  pinRequest: '#9A5B00',
  pinInfo: '#3F4D47',
  labelText: '#10241F',
  /** Bone halo behind map words, the paper colour of the website's map, so words lift off any ground. */
  labelHalo: '#EEEADF',
} as const;

/**
 * Pale tints for pieces nobody has started, from the website's demo map. They differ by hue, not by
 * lightness, so status (which goes by lightness) still reads first; the dark piece line between them
 * does the separating, at 5.8:1 or better on every tint.
 */
export const PIECE_TINTS = ['#BFD8C8', '#D8CFA6', '#B3D0BE', '#D4D7B0', '#C6D9A9', '#DCCAA9', '#B9D1CE'] as const;

/** A piece's tint by its place in the plan, cycling through the list. */
export function pieceTint(index: number): string {
  const n = PIECE_TINTS.length;
  return PIECE_TINTS[((Math.floor(index) % n) + n) % n];
}

export interface PieceStyle {
  fillColor: string;
  fillOpacity: number;
  lineColor: string;
  lineWidth: number;
}

/**
 * not-started: the piece's own pale tint; in-progress: deeper spruce; complete: solid blue.
 * `index` is the piece's place in the plan and only picks the tint.
 */
export function pieceStyle(status: PieceStatus | undefined, highlighted: boolean, index = 0): PieceStyle {
  const lineWidth = highlighted ? 6 : 3;
  const hl = (s: PieceStyle): PieceStyle => (highlighted ? { ...s, lineColor: COLORS.highlightLine } : s);
  switch (status) {
    case 'complete':
      return hl({ fillColor: COLORS.completeFill, fillOpacity: 0.6, lineColor: COLORS.completeLine, lineWidth });
    case 'in-progress':
      return hl({ fillColor: COLORS.inProgressFill, fillOpacity: 0.5, lineColor: COLORS.inProgressLine, lineWidth });
    default:
      return hl({ fillColor: pieceTint(index), fillOpacity: 0.55, lineColor: COLORS.pieceLine, lineWidth });
  }
}

export const CACHE_RADIUS = 10;
export const CACHE_RADIUS_HIGHLIGHT = 14;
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
