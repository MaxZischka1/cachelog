import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { backupDue, REMINDER_KEY } from '../core/backupReminder';
import { useCloudSync } from './CloudSync';
import { List, ListRow } from './List';
import { Button } from './Button';
import { showError } from './alerts';
import { useStore } from './store';

export function BackupReminder({ boss = false }: { boss?: boolean }) {
  const store = useStore();
  const [due, setDue] = useState(false);
  const { busy } = useCloudSync();
  const checking = boss && busy;
  useFocusEffect(useCallback(() => {
    if (checking) return;
    let active = true;
    backupDue(store).then(value => {
      if (active) setDue(value);
    }).catch(() => {});
    return () => { active = false; };
  }, [store, checking]));

  if (!due) return null;
  return <List>
    <ListRow title="Back up your work" icon="save-outline"
      subtitle={boss ? 'Connect for online backup or save a file in Settings.' : 'Save a private copy of your records in Settings.'}
      onPress={() => router.push('/settings')} />
    <Button title="Remind me tomorrow" variant="ghost" size="small" onPress={async () => {
      try {
        await store.syncSet(REMINDER_KEY, String(Date.now()));
        setDue(false);
      } catch (e) {
        showError('Could not postpone reminder', e);
      }
    }} />
  </List>;
}
