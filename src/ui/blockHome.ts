import type { DayString } from '../core/types';

export type BlockHomeAction = 'plan-first' | 'publish' | 'plan-today' | 'tallies' | 'edit';

/**
 * The block screen's one main button, which follows the day: plan the first day, send unpublished
 * changes, plan today over an old plan, enter tonight's tallies, or edit a plan sent for a later day.
 */
export function blockHomeAction(s: { publishedDay: DayString | undefined; dirty: boolean; today: DayString }): BlockHomeAction {
  if (s.dirty) return 'publish';
  if (!s.publishedDay) return 'plan-first';
  if (s.publishedDay < s.today) return 'plan-today';
  return s.publishedDay === s.today ? 'tallies' : 'edit';
}

/** Offer to start the next day's plan once nothing unpublished is in the way and none is out yet. */
export function canPlanTomorrow(s: { publishedDay: DayString | undefined; dirty: boolean; today: DayString }): boolean {
  return !s.dirty && !!s.publishedDay && s.publishedDay <= s.today;
}
