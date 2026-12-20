import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { readProgress, syncField, type Progress } from '../core/fieldSync';
import { today } from '../core/plan';
import { syncRetryDelay } from '../core/syncBackoff';
import { useAccount } from './accountContext';
import { makeStyles, useColors } from './appearance';
import { attachImages, extractImages } from './planFileImages';
import { useStoreContext } from './store';
import { spacing, touch, typo } from './theme';
import { fmtDateTime, fmtTime } from './format';

const media = { attach: attachImages, extract: extractImages };
type Status = Progress & { busy: boolean; retry: () => void; error: string; last: string };
const Sync = createContext<Status | null>(null);
export function useCloudSync() {
  const value = useContext(Sync);
  if (!value) throw new Error('Sync requires an open field workspace.');
  return value;
}

export function CloudSync({ children }: React.PropsWithChildren) {
  const { rpc, directory } = useAccount();
  const crew = directory?.membership?.crewId;
  const { store, bump, revision, logRevision } = useStoreContext();
  const [progress, setProgress] = useState<Progress>({ pending: [], delivered: {} });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [last, setLast] = useState('');
  const request = useRef<(manual: boolean) => void>(() => {});
  const retry = useCallback(() => request.current(true), []);

  useEffect(() => {
    let closed = false, running = false, rerun = false, failures = 0;
    let day = today();
    let timer: ReturnType<typeof setTimeout>;
    const call = async <T,>(name: string, args: Record<string, unknown>) => {
      if (closed || !crew) throw new Error('Workspace changed.');
      return rpc<T>(name, { ...args, p_crew: crew });
    };
    async function run() {
      if (closed || AppState.currentState === 'background') return;
      if (running) { rerun = true; return; }
      running = true;
      setBusy(true);
      if (day !== today()) { day = today(); bump(); }
      try {
        const before = await readProgress(store);
        if (closed) return;
        setProgress(before);
        const result = await syncField(store, call, media, () => { if (!closed) bump(); }, day);
        if (closed) return;
        setProgress(result);
        setError(result.errors[0] ?? '');
        failures = result.errors.length ? failures + 1 : 0;
        if (!result.errors.length) setLast(fmtTime(new Date().toISOString()));
      } catch (e) {
        failures++;
        if (!closed) setError(e instanceof Error ? e.message : 'Sync interrupted.');
      } finally {
        running = false;
        if (!closed) {
          setBusy(false);
          clearTimeout(timer);
          timer = setTimeout(run, rerun ? 1000 : syncRetryDelay(failures));
          rerun = false;
        }
      }
    }
    // Back in the app or a tap on Sync now: try at the normal pace again.
    const fresh = () => { failures = 0; void run(); };
    request.current = manual => manual ? fresh() : void run();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') fresh(); });
    void run();
    return () => { closed = true; clearTimeout(timer); sub.remove(); };
  }, [store, crew, rpc, bump]);

  useEffect(() => {
    if (revision === 0 && logRevision === 0) return;
    // A new save tries once without resetting the wait after failures.
    const wake = setTimeout(() => request.current(false), 1200);
    return () => clearTimeout(wake);
  }, [revision, logRevision]);

  return <Sync.Provider value={{ ...progress, busy, retry, error, last }}>{children}</Sync.Provider>;
}

export function SyncStatus({ blockId }: { blockId?: string }) {
  const styles = useStyles();
  const colors = useColors();
  const { busy, retry, pending, last, error } = useCloudSync();
  const { signInNeeded, accessFresh, verifiedAt } = useAccount();
  const n = pending.filter(p => !blockId || p.blockId === blockId).length;
  const label = signInNeeded ? 'Sign in again to sync' : n ? n + (n === 1 ? ' plan queued' : ' plans queued') :
    error ? 'Sync paused' : busy ? 'Checking for updates' : 'Last checked ' + last;
  // Field work never stops for an old check. The reminder tells the crew why updates are not arriving.
  const reminder = signInNeeded
    ? 'Your counts and plans stay on this phone. When you have signal, sign out from the menu and sign in with the same email.'
    : !accessFresh && verifiedAt ? 'Crew not checked with your company since ' +
      fmtDateTime(new Date(verifiedAt).toISOString()) + '. Connect to refresh.' : '';
  return <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Sync in progress' : 'Sync now'}
    disabled={busy} onPress={retry} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
    {busy ? <ActivityIndicator color={colors.primaryInk} /> :
      <Ionicons name={error ? 'cloud-offline-outline' : n ? 'cloud-upload-outline' : 'cloud-done-outline'}
        size={21} color={error ? colors.warning : colors.textMuted} />}
    <View style={styles.text}>
      <Text style={styles.title}>{label}</Text>
      {!!error && !signInNeeded && <Text style={styles.detail}>{error} Saved work stays on this device.</Text>}
      {!!reminder && <Text style={styles.detail}>{reminder}</Text>}
    </View>
    {!busy && <Text style={styles.action}>{error ? 'Retry' : 'Sync now'}</Text>}
  </Pressable>;
}
const useStyles = makeStyles(c => ({
  row: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  text: { flex: 1, gap: spacing.xs },
  title: { ...typo.subhead, color: c.textMuted },
  detail: { ...typo.caption, color: c.textMuted },
  action: { ...typo.label, color: c.primaryInk },
}));
