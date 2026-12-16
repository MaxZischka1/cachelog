import { includesPlanter } from '../../core/planterAccess';
import type { Store } from '../../core/store';
import { activeEntries } from '../../core/tally';
import type { BagUpEntry, DayString, LogEntry, PlanVersion, TallyEntry } from '../../core/types';

export interface SavedPlan { name: string; version: PlanVersion }

export async function savedPlans(store: Store): Promise<SavedPlan[]> {
  const [blocks, settings] = await Promise.all([store.listBlocks(), store.getSettings()]);
  const versions = await Promise.all(blocks.map(async b =>
    (await store.listVersions(b.id)).map(version => ({ name: b.name, version }))));
  return versions.flat().filter(({ version }) => includesPlanter(version, settings)).sort((a, b) =>
    b.version.content.day.localeCompare(a.version.content.day) ||
    b.version.publishedAt.localeCompare(a.version.publishedAt) ||
    b.version.version - a.version.version);
}

export interface HistoryDay {
  day: DayString;
  plans: SavedPlan[];
  entries: (BagUpEntry | TallyEntry)[];
  bagged: number;
  tallied: number;
}

/** Keep plan-only days distinct from days with a recorded zero. Correct the log before grouping. */
export function historyDays(plans: SavedPlan[], log: LogEntry[], planterId: string | undefined, today: DayString) {
  const days = new Map<DayString, HistoryDay>();
  function row(day: DayString) {
    const found = days.get(day);
    if (found) return found;
    const item: HistoryDay = { day, plans: [], entries: [], bagged: 0, tallied: 0 };
    days.set(day, item);
    return item;
  }
  for (const p of plans) {
    const day = p.version.content.day;
    if (day <= today) row(day).plans.push(p);
  }
  for (const e of activeEntries(log)) {
    if ((e.type !== 'bagup' && e.type !== 'tally') || e.planterId !== planterId || e.day > today) continue;
    const d = row(e.day);
    d.entries.push(e);
    d[e.type === 'bagup' ? 'bagged' : 'tallied'] += e.trees.reduce((sum, t) => sum + t.count, 0);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}
