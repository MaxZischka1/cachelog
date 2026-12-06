import { router, Stack } from 'expo-router';
import React from 'react';
import { showError } from '../ui/alerts';
import { ChipPicker } from '../ui/Pickers';
import { Screen } from '../ui/Screen';
import { Muted, Section } from '../ui/Section';
import { SetupForm } from '../ui/SetupForm';
import { useSettings } from '../ui/store';

const APPEARANCE: { value: 'day' | 'night' | 'system'; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
  { value: 'system', label: 'Follow phone' },
];

export default function SettingsScreen() {
  const { settings, save } = useSettings();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <SetupForm current={settings} save={save} onSaved={(s) => router.replace(s.role === 'crew-boss' ? '/boss' : '/planter')} />
      {settings ? (
        <Section title="Appearance">
          <ChipPicker
            options={APPEARANCE}
            value={settings.appearance ?? 'system'}
            onChange={(appearance) => {
              if (appearance) save({ ...settings, appearance }).catch((e) => showError('Could not save the appearance', e));
            }}
          />
        </Section>
      ) : null}
      {settings ? <Muted>Device ID: {settings.deviceId}</Muted> : null}
    </Screen>
  );
}
