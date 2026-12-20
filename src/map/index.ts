import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import type { BlockMap as BlockMapImpl, BlockMapProps } from './BlockMap';
import type { downloadOfflineRegion as DownloadImpl } from './offline';

/** Expo Go has no MapLibre; load the native map modules only in real builds. */
export const mapAvailable = Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/**
 * Full builds: MapLibre with a basemap. Expo Go: the Avenza-style picture map (the imported PDF is
 * the map), which needs no native map library.
 */
const nativeLibre = mapAvailable && Platform.OS !== 'web';

/** Both renderers reserve space for screen overlays. */
export const BlockMap: (props: BlockMapProps) => ReturnType<typeof BlockMapImpl> = nativeLibre ? require('./BlockMap').BlockMap : require('./ImageMap').ImageMap;

/**
 * Save the basemap around the block for use without signal. Full builds keep a MapLibre offline
 * pack; the picture map (Expo Go) fills its own tile cache. Resolves with how many tiles the
 * basemap had no picture for (the picture map only), so the screen can say detail is limited, and
 * (full builds) `notes` saying what was given up to stay within OpenFreeMap's download limits.
 */
export const downloadOfflineRegion: (...args: Parameters<typeof DownloadImpl>) => Promise<{ skipped: number; notes?: string[] } | void> = nativeLibre
  ? require('./offline').downloadOfflineRegion
  : Platform.OS === 'web'
    ? async () => {
        throw new Error('Saving the map for offline use works in the app on the phone.');
      }
    : (block, plan, onProgress) => require('./prefetch').prefetchBasemap(block, plan, onProgress);

export type { BlockMapProps, MapMode } from './BlockMap';
export { useUserLocation } from './useUserLocation';
export { blockBounds } from './geo';
export { BASEMAP_STYLE_URL, SATELLITE_STYLE_URL } from './style';
export type { MapPin } from './features';
