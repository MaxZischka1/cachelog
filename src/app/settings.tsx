import { router, Stack } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import type { DeviceSettings } from '../core/types';
import { showError } from '../ui/alerts';
import { BackupSection } from '../ui/BackupSection';
import { List, ListRow } from '../ui/List';
import { Segmented } from '../ui/Pickers';
import { Screen } from '../ui/Screen';
import { Muted, Section } from '../ui/Section';
import { SetupForm } from '../ui/SetupForm';
import { useBump, useSettings, useStore } from '../ui/store';

const APPEARANCE: { value: 'day' | 'night' | 'system'; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
  { value: 'system', label: 'Auto' },
];

export default function SettingsScreen() {
  const { settings, update } = useSettings();
  const store = useStore();
  const bump = useBump();

  // The form only needs to hear about its own fields. Changing the appearance reloads settings, and
  // handing the form a new object then would wipe a name or role typed but not yet saved.
  const identity = useMemo(
    () => settings,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings?.deviceId, settings?.userName, settings?.role, settings?.planterId],
  );

  /** The form saves its own fields onto the latest settings, so radio fields are never overwritten by an older copy. */
  const saveIdentity = useCallback(
    async (s: DeviceSettings) => {
      const latest = await store.getSettings();
      await store.saveSettings({ ...(latest ?? s), deviceId: latest?.deviceId ?? s.deviceId, userName: s.userName, role: s.role, planterId: s.planterId });
      bump();
    },
    [store, bump],
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <SetupForm current={identity} save={saveIdentity} onSaved={(s) => router.replace(s.role === 'crew-boss' ? '/boss' : '/planter')} />
      {settings ? (
        <Section title="Appearance">
          <Segmented
            options={APPEARANCE}
            value={settings.appearance ?? 'system'}
            onChange={(appearance) => {
              update({ appearance }).catch((e) => showError('Could not save the appearance', e));
            }}
          />
        </Section>
      ) : null}
      {settings ? (
        <List>
          <ListRow
            icon="radio"
            title="Crew radio"
            subtitle="Pair a LoRa radio with this phone"
            onPress={() => router.push(settings.activeBlockId ? { pathname: '/mesh', params: { blockId: settings.activeBlockId } } : '/mesh')}
          />
        </List>
      ) : null}
      {settings ? <BackupSection /> : null}
      {settings ? <Muted>Device ID: {settings.deviceId}</Muted> : null}
    </Screen>
  );
}
