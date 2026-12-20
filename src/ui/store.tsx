import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from './Button';
import { useAccount } from './accountContext';
import { bindIdentity } from '../core/fieldAccess';
import type { Store } from '../core/store';
import type { Block, DayString, DeviceSettings, Draft, ID, LogEntry, PlanVersion } from '../core/types';
import { openSqliteStore } from '../db';
import { makeStyles, useColors } from './appearance';
import { font, spacing } from './theme';

interface StoreContextValue {
  store: Store;
  /** Bumped after every write so query hooks reload. */
  revision: number;
  /** Bumped by log writes only: plan, block and settings queries do not reload for it. */
  logRevision: number;
  /** `bump()` reloads every query. `bump('log')` is for log appends that are already on screen: coalesced. `'log-now'` is the same, at once. */
  bump: (what?: 'log' | 'log-now') => void;
}

/** A burst of bag-ups reloads the log once, shortly after the last tap, not once per tap. */
export const LOG_RELOAD_MS = 400;

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children, dbName }: { children: React.ReactNode; dbName: string }) {
  const { userId, directory, signOut } = useAccount();
  const [member] = useState(directory?.membership);
  const colors = useColors();
  const styles = useStyles();
  const [store, setStore] = useState<Store | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  const [logRevision, setLogRevision] = useState(0);
  const logTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(logTimer.current), []);

  useEffect(() => {
    let cancelled = false;
    openSqliteStore(dbName)
      .then(async (s) => {
        if (!member) throw new Error('Missing crew assignment.');
        const save = s.saveSettings.bind(s);
        const identity = bindIdentity(await s.getSettings(), userId, dbName, member);
        await save(identity);
        // All settings writes, including radio, imports and backup restores, retain the account.
        s.saveSettings = value => save(bindIdentity({ ...value, deviceId: identity.deviceId }, userId, dbName, member));
        if (!cancelled) setStore(s);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [dbName, userId, member, attempt]);

  const bump = useCallback((what?: 'log' | 'log-now') => {
    if (!what) return setRevision((r) => r + 1);
    clearTimeout(logTimer.current);
    if (what === 'log-now') return setLogRevision((r) => r + 1);
    logTimer.current = setTimeout(() => setLogRevision((r) => r + 1), LOG_RELOAD_MS);
  }, []);
  const value = useMemo(() => (store ? { store, revision, logRevision, bump } : null), [store, revision, logRevision, bump]);
  const [showDetail, setShowDetail] = useState(false);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Flagline couldn’t open your saved work</Text>
        <Text style={styles.body}>Nothing has been deleted. If the phone is full, free some space, then try again.</Text>
        {/* The raw error is for support, not the first thing a planter reads. */}
        {showDetail ? <Text style={styles.detail} selectable>{error}</Text> : (
          <Text style={styles.link} accessibilityRole="button" onPress={() => setShowDetail(true)}>Show details</Text>
        )}
        <Button title="Try again" onPress={() => { setError(null); setAttempt(n => n + 1); }} />
        <Button title="Sign out" variant="secondary" onPress={() => { void signOut().catch(() => undefined); }} />
      </View>
    );
  }
  if (!value) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primaryInk} />
        <Text style={styles.body}>Loading Flagline…</Text>
      </View>
    );
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStoreContext(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}

/** The Store when a field workspace is open, for screens that also show before one is. */
export function useOptionalStore(): Store | undefined {
  return useContext(StoreContext)?.store;
}

/** The Store itself. Call `useBump()` after writes so screens refresh. */
export function useStore(): Store {
  return useStoreContext().store;
}

export function useBump(): (what?: 'log' | 'log-now') => void {
  return useStoreContext().bump;
}

export interface Query<T> {
  data: T | undefined;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export interface QueryOptions {
  /** The query never reads the log, so appending to the log does not reload it. */
  ignoreLog?: boolean;
}

function sameDeps(a: React.DependencyList | undefined, b: React.DependencyList): boolean {
  return !!a && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
}

/**
 * Runs `fn(store)` on mount, whenever `deps` change and after every store write (revision bump).
 * Keeps the previous data while reloading so screens don't flash.
 */
export function useStoreQuery<T>(fn: (store: Store) => Promise<T>, deps: React.DependencyList, options?: QueryOptions): Query<T> {
  const { store, revision, logRevision, bump } = useStoreContext();
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ran = useRef<React.DependencyList | undefined>(undefined);
  const seenLog = options?.ignoreLog ? 0 : logRevision;

  useEffect(() => {
    let cancelled = false;
    // A refresh after a write keeps what is on screen; only a new question shows "loading".
    const refresh = sameDeps(ran.current, deps);
    ran.current = deps;
    if (!refresh) setLoading(true);
    fn(store)
      .then((d) => {
        if (cancelled) return;
        setData(() => d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, revision, seenLog, ...deps]);

  const reload = useCallback(() => bump(), [bump]);
  return { data, loading, error, reload };
}

// ---------- small hooks ----------

export function useSettings() {
  const store = useStore();
  const bump = useBump();
  const q = useStoreQuery((s) => s.getSettings(), [], { ignoreLog: true });
  const save = useCallback(
    async (s: DeviceSettings) => {
      await store.saveSettings(s);
      bump();
    },
    [store, bump],
  );
  /** Merge a partial change into the current settings (no-op when settings don't exist yet). */
  const update = useCallback(
    async (patch: Partial<DeviceSettings>) => {
      const cur = await store.getSettings();
      if (!cur) return;
      await store.saveSettings({ ...cur, ...patch });
      bump();
    },
    [store, bump],
  );
  return { settings: q.data ?? null, loading: q.loading && q.data === undefined, error: q.error, save, update };
}

export function useBlocks() {
  return useStoreQuery((s) => s.listBlocks(), [], { ignoreLog: true });
}

export function useBlock(id: ID | undefined) {
  return useStoreQuery<Block | null>((s) => (id ? s.getBlock(id) : Promise.resolve(null)), [id], { ignoreLog: true });
}

export function useLatestVersion(blockId: ID | undefined) {
  return useStoreQuery<PlanVersion | null>((s) => (blockId ? s.getLatestVersion(blockId) : Promise.resolve(null)), [blockId], { ignoreLog: true });
}

export function useRadioDispatches(blockId: ID | undefined, version?: number, publishedAt?: string) {
  return useStoreQuery(
    store => blockId && version !== undefined && publishedAt
      ? store.listRadioDispatches(blockId, version, publishedAt) : Promise.resolve([]),
    [blockId, version, publishedAt],
    { ignoreLog: true },
  );
}

export function useVersions(blockId: ID | undefined) {
  return useStoreQuery<PlanVersion[]>((s) => (blockId ? s.listVersions(blockId) : Promise.resolve([])), [blockId], { ignoreLog: true });
}

export function useDraft(blockId: ID | undefined) {
  return useStoreQuery<Draft | null>((s) => (blockId ? s.getDraft(blockId) : Promise.resolve(null)), [blockId], { ignoreLog: true });
}

/** Log entries for a block; `day` undefined = whole season. */
export function useLog(blockId: ID | undefined, day?: DayString) {
  return useStoreQuery<LogEntry[]>((s) => (blockId ? s.listLog(blockId, day) : Promise.resolve([])), [blockId, day]);
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  return 'Something went wrong.';
}

const useStyles = makeStyles((colors) => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.bg, gap: spacing.lg },
  title: { fontSize: font.large, fontWeight: '700', color: colors.text, textAlign: 'center' },
  body: { fontSize: font.body, color: colors.text, textAlign: 'center' },
  detail: { fontSize: font.small, color: colors.textMuted, textAlign: 'center' },
  link: { fontSize: font.body, fontWeight: '700', color: colors.primaryInk, paddingVertical: spacing.md },
}));
