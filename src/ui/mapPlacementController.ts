import type { Block } from '../core/types';
import type { MapBounds } from '../import/types';

export interface MapPlacementSource {
  name: string;
  block: Block | null;
  preview?: () => Promise<string>;
}
type PlacementHandler = (source: MapPlacementSource) => Promise<MapBounds | undefined>;

let handler: PlacementHandler | undefined;

/** Connect the root dialog to imports started from Files or from within the app. */
export function registerMapPlacement(next: PlacementHandler): () => void {
  handler = next;
  return () => {
    if (handler === next) handler = undefined;
  };
}

export function requestMapPlacement(source: MapPlacementSource): Promise<MapBounds | undefined> | undefined {
  return handler?.(source);
}
