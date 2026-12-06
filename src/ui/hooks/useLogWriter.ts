import { useCallback, useMemo } from 'react';
import { planForDay } from '../../core/plan/planForDay';
import { daySummary, makeEntry, voidEntry } from '../../core/tally';
import type { DayString, ID, LogEntry } from '../../core/types';
import { fmtDay } from '../format';
import { useBlock, useBump, useLog, useSettings, useStore, useVersions } from '../store';

type EntryOf<T extends LogEntry['type']> = Extract<LogEntry, { type: T }>;
type Fields<T extends LogEntry['type']> = Omit<EntryOf<T>, 'id' | 'blockId' | 'day' | 'createdAt' | 'deviceId' | 'author' | 'type'>;

/** Append-only log writes for one block/day, stamped with this device and user. */
export function useLogWriter(blockId: ID | undefined, day: DayString) {
  const store = useStore();
  const bump = useBump();
  const { settings } = useSettings();

  const add = useCallback(
    async <T extends LogEntry['type']>(type: T, fields: Fields<T>): Promise<EntryOf<T>> => {
      if (!blockId) throw new Error('No block selected.');
      if (!settings) throw new Error('Set up this phone first (name and role).');
      const e = makeEntry(type, fields, {
        blockId, day, deviceId: settings.deviceId, author: settings.userName,
        planterId: settings.role === 'planter' && settings.activeBlockId === blockId ? settings.planterId : undefined,
      });
      await store.appendLog([e]);
      bump();
      return e;
    },
    [blockId, day, settings, store, bump],
  );

  const voidIt = useCallback(
    async (target: LogEntry, reason: string) => {
      if (!settings) throw new Error('Set up this phone first (name and role).');
      await store.appendLog([voidEntry(target, reason, { deviceId: settings.deviceId, author: settings.userName })]);
      bump();
    },
    [settings, store, bump],
  );

  return { add, voidIt };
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
