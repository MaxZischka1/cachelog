import type { PinState } from '../core/tally';
import type { EmergencyInfo, Hazard, LngLat } from '../core/types';
import { fmtLngLat } from './format';

/** Whether a block has any emergency details to show yet. */
export function hasEmergencyInfo(e: EmergencyInfo | undefined): boolean {
  if (!e) return false;
  return !!(e.musterPoint || e.helipad || e.radioChannel?.trim() || e.evacRoute?.trim() || e.nearestHospital?.trim() || e.notes?.trim());
}

/** What the emergency card would show as "Not set" and a crew would need. */
export function missingEmergency(e: EmergencyInfo): string[] {
  return [
    e.radioChannel?.trim() ? null : 'radio channel',
    e.musterPoint ? null : 'muster point',
    e.evacRoute?.trim() ? null : 'evacuation route',
    e.nearestHospital?.trim() ? null : 'nearest hospital',
  ].filter((item): item is string => item !== null);
}

/** Every hazard a planter should know about: the boss's, then the ones the crew has flagged. */
export function hazardLines(hazards: readonly Pick<Hazard, 'note'>[], open: readonly PinState[]): string[] {
  return [
    ...hazards.map((h) => h.note?.trim() || 'Hazard marked on the map'),
    ...open
      .filter((s) => s.pin.kind === 'hazard')
      .map((s) => (s.pin.note?.trim() ? `${s.pin.note.trim()} (${s.pin.author})` : `Hazard flagged by ${s.pin.author}`)),
  ];
}

/** Text to read out, paste or send when someone needs to know where you are. */
export function positionMessage(blockName: string, position: LngLat, accuracyM: number | null | undefined): string {
  return `My position on ${blockName}: ${fmtLngLat(position)}${accuracyM != null ? ` (±${Math.round(accuracyM)} m)` : ''}`;
}
