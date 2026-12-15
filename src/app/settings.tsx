import { router, Stack } from 'expo-router';
import React, { useCallback } from 'react';
import type { DeviceSettings } from '../core/types';
import { useSidebar } from '../ui/Sidebar';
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
  const openMenu = useSidebar();
  const { settings, update } = useSettings();
  const store = useStore();
  const bump = useBump();

  // Only reset the editor if the saved identity changes, never for appearance or radio updates.
  const identityKey = JSON.stringify([settings?.deviceId, settings?.userName, settings?.role, settings?.planterId]);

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
      <List><ListRow icon="person-outline" title="Account and organization" onPress={openMenu} /></List>
      <SetupForm key={identityKey} current={settings ?? null} save={saveIdentity} onSaved={(s) => router.replace(s.role === 'crew-boss' ? '/boss' : '/planter')} />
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
