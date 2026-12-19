import { planForDay } from '../plan/planForDay';
import type { BagUpEntry, DayString, ID, LogEntry, PieceStatusEntry, PinEntry, Planter, PlanVersion, Timestamp } from '../types';
import { activeEntries, compareFieldEntries, entriesForDay } from './log';
import { openPins } from './pins';
import { pieceStatuses } from './reconcile';
import { sumCounts } from './util';

/**
 * Where the day stands, from what has reached this phone. Nothing here is live: planters' entries
 * arrive when the boss opens crew files or by radio, and the log keeps only the time each entry was
 * made, not when it got here.
 */
export interface DayProgress {
  /** The published version the crew list and pieces come from. */
  source: PlanVersion;
  /** False when no version was published for the day itself and a neighbouring one stands in. */
  exact: boolean;
  bagged: {
    trees: number;
    /** Planters on the list with a bag-up that counts. */
    reporting: number;
    roster: number;
    /** People with bag-ups who are not on the list. Their trees are in the total. */
    offList: number;
    /** When the newest counted bag-up was logged. */
    newest: Timestamp | undefined;
  };
  /** Planters on the list with nothing from their own phone dated this day. */
  silent: Planter[];
  /** Open crew pins from any day. */
  pins: { open: number; newest: PinEntry | undefined };
  pieces: { done: number; total: number; lastMark: PieceStatusEntry | undefined };
}

/** Entry types a planter's phone creates. Tallies are typed in by the boss, so they don't count. */
function planterOf(e: LogEntry): ID | undefined {
  switch (e.type) {
    case 'bagup':
    case 'pin':
    case 'pin-resolved':
    case 'piece-status':
    case 'plan-read':
      return e.planterId;
    default:
      return undefined;
  }
}

function newestTime(entries: LogEntry[]): Timestamp | undefined {
  let best: Timestamp | undefined;
  for (const e of entries) if (!best || Date.parse(e.createdAt) > Date.parse(best)) best = e.createdAt;
  return best;
}

/** null when nothing has been published, so there is no crew list to measure against. */
export function dayProgress(
  versions: readonly PlanVersion[],
  log: LogEntry[],
  blockId: ID,
  day: DayString,
  ownDeviceId?: string,
): DayProgress | null {
  const dayPlan = planForDay(versions, day);
  if (!dayPlan) return null;
  const { content, source, exact } = dayPlan;

  const bagups = entriesForDay(log, blockId, day).filter((e): e is BagUpEntry => e.type === 'bagup');
  const listed = new Set(content.planters.map((p) => p.id));
  const reporting = new Set(bagups.map((e) => e.planterId));
  const onList = [...reporting].filter((id) => listed.has(id)).length;

  // The raw log on purpose: an entry that was later voided still arrived from that planter.
  const heard = new Set(log.filter((e) => e.blockId === blockId && e.day === day && e.deviceId !== ownDeviceId).map(planterOf));

  const pins = openPins(log, blockId);

  // For a fallback plan, use its geometry but never future status entries or yesterday's cutoff.
  const statuses = pieceStatuses({ ...content, day }, log);
  const pieceIds = new Set(content.pieces.map((p) => p.id));
  const marks = activeEntries(log)
    .filter((e): e is PieceStatusEntry => e.type === 'piece-status' && e.blockId === blockId && e.day <= day && pieceIds.has(e.pieceId))
    .sort(compareFieldEntries);

  return {
    source,
    exact,
    bagged: {
      trees: bagups.reduce((n, e) => n + sumCounts(e.trees), 0),
      reporting: onList,
      roster: content.planters.length,
      offList: reporting.size - onList,
      newest: newestTime(bagups),
    },
    silent: content.planters.filter((p) => !heard.has(p.id)),
    pins: { open: pins.length, newest: pins[0] },
    pieces: {
      done: content.pieces.filter((p) => statuses[p.id] === 'complete').length,
      total: content.pieces.length,
      lastMark: marks[marks.length - 1],
    },
  };
}
