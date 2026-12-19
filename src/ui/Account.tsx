import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Text, View } from 'react-native';
import * as api from '../core/account';
import { grantFresh, workspaceFor, type Membership } from '../core/fieldAccess';
import { Context } from './accountContext';
import { useColors } from './appearance';
import { Button } from './Button';
import { Login } from './Login';
import { Organization } from './Organization';

type Saved = Pick<api.Session, 'id' | 'email' | 'refresh'> & { member?: Membership; checked?: number };
type Roster = { members: { id: string; name: string }[] };
const key = 'cachelog.session.v1';
const web = Platform.OS === 'web';
const read = async () => web ? sessionStorage.getItem(key) : SecureStore.getItemAsync(key);
async function write(data: Saved | null) {
  if (web) {
    // Browser storage is mutable. Reauthorize before opening any database on reload.
    if (data) sessionStorage.setItem(key, JSON.stringify({ id: data.id, email: data.email, refresh: data.refresh }));
    else sessionStorage.removeItem(key);
  } else if (data) {
    await SecureStore.setItemAsync(key, JSON.stringify(data), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  } else await SecureStore.deleteItemAsync(key);
}

function workspace(data: Saved | null | undefined) {
  return data?.member && workspaceFor(data.id, data.member, data.checked ?? 0);
}

export function AccountGate({ children }: { children: (db: string) => React.ReactNode }) {
  const colors = useColors();
  const [state, setState] = useState<Saved | null>();
  const [directory, setDirectory] = useState<api.Directory | null>(null);
  const [roster, setRoster] = useState<Roster & { db: string }>();
  const [readAttempt, setReadAttempt] = useState(0);
  const [error, setError] = useState('');
  const [signInNeeded, setSignInNeeded] = useState(false);
  const session = useRef<api.Session | null>(null);
  const saved = useRef<Saved | null>(null);
  const queue = useRef(Promise.resolve());
  const enqueue = useCallback(<T,>(run: () => Promise<T>) => {
    const next = queue.current.then(run);
    queue.current = next.then(() => undefined, () => undefined);
    return next;
  }, []);

  const clear = useCallback(async () => {
    saved.current = session.current = null;
    setState(null);
    setDirectory(null);
    setRoster(undefined);
    setError('');
    setSignInNeeded(false);
    await write(null);
  }, []);
  // The server refused the saved sign-in. With field records open, keep them open: a crew out of
  // coverage must still be able to log and tally. Online actions stay blocked until the person
  // signs in again, which reopens the same workspace for the same account, company, crew and role.
  const lost = useCallback(async () => {
    const current = saved.current;
    if (!web && current && workspace(current)) {
      session.current = null;
      saved.current = { ...current, refresh: '' };
      setSignInNeeded(true);
      await write(saved.current).catch(() => undefined);
    } else await clear();
  }, [clear]);
  const signOut = useCallback(() => enqueue(async () => {
    const token = session.current?.access;
    await clear();
    if (token) void api.logout(token).catch(() => undefined);
  }), [clear, enqueue]);

  const connect = useCallback(async () => {
    if (!saved.current) throw new Error('Please sign in again.');
    if (!saved.current.refresh) throw new api.InvalidSession();
    if (!session.current || session.current.expiresAt < Date.now() + 60000) {
      const next = await api.renew(saved.current.refresh);
      if (next.id !== saved.current.id) throw new api.InvalidSession();
      session.current = next;
      saved.current = { ...saved.current, email: next.email, refresh: next.refresh };
      await write(saved.current);
    }
    return session.current.access;
  }, []);

  const deleteAccount = useCallback((proof: string) => {
    const owner = state?.id;
    return enqueue(async () => {
      const current = saved.current;
      if (!owner || current?.id !== owner) throw new Error('Account changed. Sign in again.');
      // On an interrupted response, never reopen an offline workspace without a server check.
      const result = await api.deleteWithProof(owner, current.email, proof, () =>
        write({ id: owner, email: current.email, refresh: current.refresh }));
      if (result === 'deleted') {
        await clear();
        setError('Account deleted. Your previous workspace cannot be restored.');
      } else if (result === 'unknown') {
        await clear();
        setError('Deletion could not be confirmed. Use Recover account to check before signing up again.');
      } else {
        await write(current);
        throw new Error(result === 'last_admin'
          ? 'You are the last administrator. Ask your Blockline operator to appoint another administrator before deleting your account.'
          : 'Verification expired. Request a new code and try again.');
      }
    });
  }, [state?.id, clear, enqueue]);

  const signOutOthers = useCallback(() => {
    const owner = saved.current?.id;
    return enqueue(async () => {
      if (!owner || owner !== saved.current?.id) throw new Error('Account changed.');
      try {
        await api.logoutOthers(await connect());
      } catch (e) {
        if (e instanceof api.InvalidSession) {
          await lost();
          if (!saved.current?.refresh) setError(e.message);
        }
        throw e;
      }
    });
  }, [lost, connect, enqueue]);

  const rpc = useCallback(<T,>(name: string, args: Record<string, unknown>) => {
    const owner = saved.current?.id;
    return enqueue(async () => {
      if (!owner || owner !== saved.current?.id) throw new Error('Account changed.');
      try {
        const result = await api.rpc<T>(await connect(), name, args);
        if (name === 'directory') {
          const data = result as api.Directory;
          const next = { ...saved.current, member: data.membership ?? undefined, checked: Date.now() };
          saved.current = next;
          setDirectory(data);
          setState(next);
          setError('');
          await write(next);
        } else if (name === 'my_crew') {
          const db = workspace(saved.current);
          if (db && saved.current.member?.role === 'crew-boss') {
            const { members } = result as Roster;
            setRoster({ db, members });
            if (!web) await Storage.setItem('roster-' + db, JSON.stringify(members));
          }
        }
        return result;
      } catch (e) {
        if (e instanceof api.InvalidSession) await lost();
        throw e;
      }
    });
  }, [lost, connect, enqueue]);

  const refresh = useCallback(async () => {
    const d = await rpc<api.Directory>('directory', {});
    if (d.membership?.role === 'crew-boss' && workspace(saved.current)) await rpc('my_crew', {});
  }, [rpc]);
  const check = useCallback(() => {
    const current = saved.current;
    if (!current) return;
    if (!workspace(current) && current.member?.crewId) {
      setState({ ...current, member: undefined });
      setDirectory(null);
    }
    void refresh().catch(e => setError(e.message));
  }, [refresh]);

  useEffect(() => {
    let disposed = false;
    read().then(async raw => {
      if (disposed) return;
      const data: Saved | 'offline' | null = raw ? JSON.parse(raw) : null;
      // A sign-in the server refused keeps an empty refresh token and the cached crew, so the
      // field records stay open offline (native only; the web client always rechecks).
      if (!data || data === 'offline' || !data.id || (!data.refresh && (web || !data.member))) {
        setState(null);
        return;
      }
      const user: Saved = web ? { id: data.id, email: data.email, refresh: data.refresh } : data;
      const db = workspace(user);
      if (db && user.member?.role === 'crew-boss') {
        const cached = await Storage.getItem('roster-' + db).catch(() => null);
        if (disposed) return;
        if (cached) setRoster({ db, members: JSON.parse(cached) });
      }
      saved.current = user;
      setSignInNeeded(!user.refresh);
      if (db && user.member) setDirectory({ membership: user.member, companies: [], adminCompanies: [] });
      setState(user);
      check();
    }).catch(() => {
      if (!disposed) setError('Unable to open your saved session. Unlock the device and try again.');
    });
    const sub = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') check(); }, 5 * 60_000);
    return () => { disposed = true; sub.remove(); clearInterval(timer); };
  }, [check, readAttempt]);

  if (state === null) return <Login message={error} onLogin={async user => {
    const next = { id: user.id, email: user.email, refresh: user.refresh };
    try { await write(next); }
    catch {
      void api.logout(user.access).catch(() => undefined);
      throw new Error('Could not save this sign-in. Unlock your phone, check storage and request a new code.');
    }
    saved.current = next;
    session.current = user;
    setSignInNeeded(false);
    setError('');
    setState(next);
    check();
  }} />;
  const db = workspace(state);
  const members = db && roster?.db === db ? roster.members : [];
  const accessFresh = !signInNeeded && grantFresh(state?.member, state?.checked ?? 0);
  return <Context.Provider value={{ signInNeeded, accessFresh, rosterReady: !!db && roster?.db === db, userId: state?.id ?? '', verifiedAt: state?.checked ?? 0, members, email: state?.email ?? null, directory, refresh, rpc, signOut, signOutOthers, deleteAccount }}>
    {db ? <React.Fragment key={db}>{children(db)}</React.Fragment>
      : directory && !directory.membership?.crewId ? <Organization />
      : <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24, gap: 18 }}>
        {error || directory ? <>
          <Text style={{ color: colors.text }}>{error || 'Reconnect to verify your crew and role.'}</Text>
          <Button title="Retry" onPress={() => {
            setError('');
            if (state) check();
            else setReadAttempt(n => n + 1);
          }} />
          <Button title="Return to sign in" variant="secondary" onPress={() => signOut().catch(e => setError(e.message))} />
        </> : <ActivityIndicator color={colors.primaryInk} />}
      </View>}
  </Context.Provider>;
}
