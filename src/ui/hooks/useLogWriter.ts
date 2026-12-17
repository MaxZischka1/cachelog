import { stageEntry } from '../logRecovery';
import { signedPlanter } from '../../core/planterAccess';
import { useCallback, useMemo } from 'react';
import { planForDay } from '../../core/plan/planForDay';
import { daySummary, makeEntry, voidEntry } from '../../core/tally';
import type { DayString, ID, LogEntry } from '../../core/types';
import { fmtDay } from '../format';
import { commitOptimistically, workspaceLog } from '../optimisticLog';
import { useBlock, useBump, useLog, useSettings, useStore, useVersions } from '../store';

type EntryOf<T extends LogEntry['type']> = Extract<LogEntry, { type: T }>;
type Fields<T extends LogEntry['type']> = Omit<EntryOf<T>, 'id' | 'blockId' | 'day' | 'createdAt' | 'deviceId' | 'author' | 'type'>;

/**
 * Append-only log writes for one block/day, stamped with this device and user.
 *
 * Optimistic: `addNow` puts the entry on screen before it returns and the database write follows.
 * `saved` resolves when it is stored, and rejects, after the entry has been taken off the screen
 * again, when it could not be. Writes are queued so they never overlap.
 */
export function useLogWriter(blockId: ID | undefined, day: DayString) {
  const store = useStore();
  const bump = useBump();
  const { settings } = useSettings();

  // `showNow`: the entry is on screen already (the Today count), so the reload can wait for a pause
  // in the tapping. Screens that wait for the write have not shown it, so they reload at once.
  const commit = useCallback(
    (entry: LogEntry, showNow: boolean): Promise<void> => {
      if (!settings?.workspaceId) throw new Error('Sign in to continue.');
      const clear = stageEntry(settings.workspaceId, entry);
      const write = async (item: LogEntry) => {
        try {
          await store.appendLog([item]);
        } finally {
          // A completed write must never look failed because cleanup failed.
          try { clear(); } catch { /* Startup replays the same ID. */ }
        }
      };
      return commitOptimistically(entry, write, () => bump(showNow ? 'log' : 'log-now'), workspaceLog(store));
    },
    [store, bump, settings],
  );

  const build = useCallback(
    <T extends LogEntry['type']>(type: T, fields: Fields<T>): EntryOf<T> => {
      if (!blockId) throw new Error('No block selected.');
      if (!settings) throw new Error('Sign in to continue.');
      if (settings.role === 'planter' && (!signedPlanter(settings) || settings.activeBlockId !== blockId ||
          ('planterId' in fields && fields.planterId !== settings.accountId))) {
        throw new Error('Open your assigned plan to log an entry.');
      }
      return makeEntry(type, fields, {
        blockId, day, deviceId: settings.deviceId, author: settings.userName,
        planterId: settings.role === 'planter' && settings.activeBlockId === blockId ? settings.planterId : undefined,
      });
    },
    [blockId, day, settings],
  );

  /** For the Today pad, whose count shows the entry at once. Throws if this phone is not set up. */
  const addNow = useCallback(
    <T extends LogEntry['type']>(type: T, fields: Fields<T>): { entry: EntryOf<T>; saved: Promise<void> } => {
      const entry = build(type, fields);
      return { entry, saved: commit(entry, true) };
    },
    [build, commit],
  );

  /** For screens that wait for the write: resolves with the entry once it is stored. */
  const add = useCallback(
    async <T extends LogEntry['type']>(type: T, fields: Fields<T>): Promise<EntryOf<T>> => {
      const entry = build(type, fields);
      await commit(entry, false);
      return entry;
    },
    [build, commit],
  );

  /** `onScreenNow`: the caller already shows the void (Today's count); otherwise the screen waits for the write. */
  const voidIt = useCallback(
    async (target: LogEntry, reason: string, onScreenNow = false): Promise<void> => {
      if (!settings) return Promise.reject(new Error('Sign in to continue.'));
      if (settings.role === 'planter' && (!signedPlanter(settings) || !('planterId' in target) ||
          target.planterId !== settings.accountId)) return Promise.reject(new Error('Only your own entries can be corrected.'));
      return commit(voidEntry(target, reason, { deviceId: settings.deviceId, author: settings.userName }), onScreenNow);
    },
    [settings, commit],
  );

  return { add, addNow, voidIt };
}

/** Block + the plan that applied on `day` + that day's log + summary. */
export function useDayData(blockId: ID | undefined, day: DayString) {
  const { data: block } = useBlock(blockId);
  const { data: versions } = useVersions(blockId);
  const logQ = useLog(blockId, day);
  const log = logQ.data;

  const dayPlan = useMemo(() => (versions ? planForDay(versions, day) : null), [versions, day]);
  const plan = dayPlan?.content ?? null;
  const summary = useMemo(() => (plan && block && log ? daySummary(plan, block, log) : null), [plan, block, log]);
  /** Said on screen when no plan was published for the day itself. */
  const planNote = dayPlan && !dayPlan.exact ? `No plan for this day. Using v${dayPlan.source.version}, made for ${fmtDay(dayPlan.source.content.day)}.` : null;
  return { block: block ?? null, plan, planNote, log: log ?? [], summary, loading: block === undefined || versions === undefined || log === undefined };
}
