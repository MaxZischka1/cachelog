import type { Piece, RasterLayer, VectorLayer } from '../core/types';

/** Where an import is up to. `null` while it waits for the person to choose something. */
export type ImportProgress = (status: { label: string; fraction?: number } | null) => void;

/** The callback uses PDF page numbers as shown by a reader, starting at 1. */
export interface MapImportOptions {
  /** Called as each real stage starts: reading, drawing, finding shapes, saving. */
  onProgress?: ImportProgress;
  pickPdfPage?: (pages: readonly number[], totalPages: number, georeferenced?: false) => Promise<number | undefined>;
  placeMap?: (name: string, preview?: () => Promise<string>) => Promise<MapBounds | undefined>;
}

export interface MapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export type ImportResult =
  | { kind: 'raster'; layer: RasterLayer; warnings: string[] }
  | { kind: 'vector'; layer: VectorLayer; pieces: Piece[]; warnings: string[] }
  | {
      kind: 'geopdf';
      page: number;
      totalPages: number;
      /** The map page drawn as an image, placed by its georeferencing. */
      layer: RasterLayer;
      /** Shapes from the layer that most looks like the area to plant, if any. */
      outline: VectorLayer | null;
      /** Those shapes as pieces, ready to add to the plan. */
      pieces: Piece[];
      /** Every PDF layer with closed shapes inside the map frame, best guess first. */
      candidates: { name: string; polygons: number; areaHa: number }[];
      /** Text printed on the page (prescription table, block number...). */
      text: string[];
      warnings: string[];
    };
