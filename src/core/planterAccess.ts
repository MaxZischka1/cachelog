import type { DeviceSettings, PlanVersion } from './types';

export const PLAN_FOR_OTHER_ACCOUNT = 'This plan does not list your signed-in account. Ask your crew boss to add you from the crew roster and share a new plan. Older plans that only list names cannot be linked automatically.';

/** Display names, including unique names, are never proof of identity. */
export function signedPlanter(settings?: DeviceSettings | null) {
  return settings?.role === 'planter' && settings.accountId && settings.planterId === settings.accountId
    ? settings.accountId : undefined;
}

export function includesPlanter(version: PlanVersion, settings?: DeviceSettings | null) {
  const id = signedPlanter(settings);
  return !!id && version.content.planters.some((p) => p.id === id);
}
