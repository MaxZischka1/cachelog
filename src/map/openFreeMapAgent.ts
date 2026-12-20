/**
 * Sends the app's own User-Agent with every OpenFreeMap request MapLibre makes (map view and offline
 * packs), as OpenFreeMap's terms ask. Uses maplibre-react-native's TransformRequestManager, which
 * sets the header natively on iOS (MLNNetworkConfiguration delegate) and Android (OkHttp interceptor).
 * Only loaded in full builds (it needs the native MapLibre module).
 */
import { TransformRequestManager } from '@maplibre/maplibre-react-native';
import Constants from 'expo-constants';
import { crewOpsUserAgent, OPENFREEMAP_URL_MATCH } from './offlineLimits';

let registered = false;

/** Safe to call often; registers once. Never throws (a missing header must not stop the map). */
export function registerOpenFreeMapUserAgent(): void {
  if (registered) return;
  try {
    TransformRequestManager.addHeader({
      id: 'openfreemap-user-agent',
      match: OPENFREEMAP_URL_MATCH,
      name: 'User-Agent',
      value: crewOpsUserAgent(Constants.expoConfig?.version ?? Constants.nativeApplicationVersion),
    });
    registered = true;
  } catch {
    // Older native module or none: requests go out with MapLibre's default User-Agent.
  }
}
