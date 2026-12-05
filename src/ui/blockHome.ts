import type { DayString } from '../core/types';

export type BlockHomeAction = 'plan-first' | 'publish' | 'plan-today' | 'send' | 'edit';

/** The one thing the crew boss most likely wants to do next on a block. */
export function blockHomeAction(s: { publishedDay: DayString | undefined; dirty: boolean; today: DayString; awaiting: number }): BlockHomeAction {
  if (s.dirty) return 'publish';
  if (!s.publishedDay) return 'plan-first';
  if (s.publishedDay < s.today) return 'plan-today';
  return s.awaiting > 0 ? 'send' : 'edit';
}

/** Offer to start the next day's plan once nothing unpublished is in the way and none is out yet. */
export function canPlanTomorrow(s: { publishedDay: DayString | undefined; dirty: boolean; today: DayString }): boolean {
  return !s.dirty && !!s.publishedDay && s.publishedDay <= s.today;
}
