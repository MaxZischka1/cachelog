import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { Context } from './accountContext';
import * as SecureStore from 'expo-secure-store';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Text, View } from 'react-native';
import * as api from '../core/account';
import { useColors } from './appearance';
import { Button } from './Button';
import { Login } from './Login';
import { Organization } from './Organization';

type Directory = api.Directory;
type Saved = Pick<api.Session, 'id' | 'email' | 'refresh'> & { workspace?: string };
const key = 'cachelog.session.v1';
const read = async () => Platform.OS === 'web' ? sessionStorage.getItem(key) : SecureStore.getItemAsync(key);
async function write(data: Saved | 'offline' | null) {
  if (Platform.OS === 'web') {
    if (data) sessionStorage.setItem(key, JSON.stringify(data));
    else sessionStorage.removeItem(key);
  } else if (data) {
    await SecureStore.setItemAsync(key, JSON.stringify(data), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  } else await SecureStore.deleteItemAsync(key);
}

// SQLite web reserves only 64 bytes for the full path, including journal suffixes.
function workspaceFor(id: string, d: Directory) {
  const m = d.membership;
  const company = m?.status === 'approved' && m.crewId ? m.companyId : d.adminCompanies[0]?.id;
  return company ? bytesToHex(sha256(id + ':' + company)).slice(0, 32) + '.db' : undefined;
}

/** Serialize token rotation and directory writes, including when returning from background. */
export function AccountGate({ children }: { children: (db: string) => React.ReactNode }) {
  const colors = useColors();
  const [state, setState] = useState<Saved | 'offline' | null>();
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [error, setError] = useState('');
  const session = useRef<api.Session | null>(null);
  const saved = useRef<Saved | null>(null);
  const queue = useRef(Promise.resolve());
  const enqueue = useCallback(<T,>(run: () => Promise<T>) => {
    const next = queue.current.then(run);
    queue.current = next.then(() => undefined, () => undefined);
    return next;
  }, []);

  const clear = useCallback(async () => {
    await write(null);
    saved.current = session.current = null;
    setState(null);
    setDirectory(null);
    setError('');
  }, []);
  const signOut = useCallback(() => enqueue(async () => {
    const token = session.current?.access;
    await clear();
    if (token) void api.logout(token).catch(() => undefined);
  }), [clear, enqueue]);

  const connect = useCallback(async () => {
    if (!saved.current) throw new Error('Please sign in again.');
    if (!session.current || session.current.expiresAt < Date.now() + 60000) {
      const { workspace, refresh, id } = saved.current;
      const next = await api.renew(refresh);
      if (next.id !== id) throw new api.InvalidSession();
      session.current = next;
      saved.current = { id, email: next.email, refresh: next.refresh, workspace };
      await write(saved.current);
    }
    return session.current.access;
  }, []);

  const rpc = useCallback(<T,>(name: string, args: Record<string, unknown>) => {
    const owner = saved.current?.id;
    return enqueue(async () => {
      if (!owner || owner !== saved.current?.id) throw new Error('Account changed.');
      try {
        const result = await api.rpc<T>(await connect(), name, args);
        if (name === 'directory' && saved.current) {
          const data = result as Directory;
          const next = { ...saved.current, workspace: workspaceFor(owner, data) };
          await write(next);
          saved.current = next;
          setDirectory(data);
          setState(next);
          setError('');
        }
        return result;
      } catch (e) {
        if (e instanceof api.InvalidSession) await clear();
        throw e;
      }
    });
  }, [clear, connect, enqueue]);
  const refresh = useCallback(async () => { await rpc<Directory>('directory', {}); }, [rpc]);
  const check = useCallback(() => {
    if (saved.current) void refresh().catch(e => setError(e.message));
  }, [refresh]);

  useEffect(() => {
    let disposed = false;
    read().then(raw => {
      if (disposed) return;
      const data: Saved | 'offline' | null = raw ? JSON.parse(raw) : null;
      if (data && data !== 'offline') saved.current = data;
      setState(data);
      check();
    }).catch(() => {
      if (!disposed) setError('Unable to open your saved session. Unlock the device and try again.');
    });
    const sub = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    return () => { disposed = true; sub.remove(); };
  }, [check]);

  if (state === null) return <Login message={error} onLogin={async user => {
    const next = { id: user.id, email: user.email, refresh: user.refresh };
    await write(next);
    saved.current = next;
    session.current = user;
    setError('');
    setState(next);
    check();
  }} offline={async () => {
    await write('offline');
    setState('offline');
  }} />;
  const workspace = state === 'offline' ? 'cachelog.db' : state?.workspace;
  const email = state && state !== 'offline' ? state.email : null;
  return <Context.Provider value={{ email, directory, refresh, rpc, signOut }}>
    {workspace ? <React.Fragment key={workspace}>{children(workspace)}</React.Fragment>
      : directory ? <Organization />
      : <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24, gap: 18 }}>
        {error ? <>
          <Text style={{ color: colors.text }}>{error}</Text>
          {state ? <Button title="Retry" onPress={() => { setError(''); check(); }} /> : null}
          <Button title="Return to sign in" variant="secondary" onPress={() => signOut().catch(e => setError(e.message))} />
        </> : <ActivityIndicator color={colors.primaryInk} />}
      </View>}
  </Context.Provider>;
}
