import { Directory, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { findPreviousWorkspaces, type PreviousScan } from '../../core/previousWorkspaces';
import { openSqliteStore } from '../../db';
import { useAccount } from '../accountContext';
import { useSettings } from '../store';

/** Names in expo-sqlite's default folder (<documents>/SQLite on iOS and Android). The web build cannot list its files. */
function databaseFiles(): string[] {
  if (Platform.OS === 'web') return [];
  const dir = new Directory(Paths.document, 'SQLite');
  return dir.exists ? dir.list().map(entry => entry.name) : [];
}

/** Earlier record files of this account on this phone. Null while looking. */
export function usePreviousWorkspaces(): PreviousScan | null {
  const { userId } = useAccount();
  const current = useSettings().settings?.workspaceId;
  const [scan, setScan] = useState<PreviousScan | null>(null);
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => findPreviousWorkspaces({ accountId: userId, currentFile: current, files: databaseFiles(), open: openSqliteStore }))
      .then(result => { if (!cancelled) setScan(result); })
      .catch(() => { if (!cancelled) setScan({ found: [], unreadable: 1 }); });
    return () => { cancelled = true; };
  }, [userId, current]);
  return scan;
}
