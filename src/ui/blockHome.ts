import type { DayString } from '../core/types';

export type BlockHomeAction = 'plan-first' | 'publish';

/**
 * The block screen's one big button: only while there is something being edited (or nothing yet to
 * show). Once a plan is out, the screen is status and places to go.
 */
export function blockHomeAction(s: { publishedDay: DayString | undefined; dirty: boolean }): BlockHomeAction | undefined {
  if (s.dirty) return 'publish';
  return s.publishedDay ? undefined : 'plan-first';
}

/** Offer to start the next day's plan once nothing unpublished is in the way and none is out yet. */
export function canPlanTomorrow(s: { publishedDay: DayString | undefined; dirty: boolean; today: DayString }): boolean {
  return !s.dirty && !!s.publishedDay && s.publishedDay <= s.today;
}
