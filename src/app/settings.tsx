import { DataNotice } from '../ui/DataNotice';
import { router, Stack } from 'expo-router';
import React from 'react';
import { useAccount } from '../ui/accountContext';
import { offlineWindow } from '../core/fieldAccess';
import { useSidebar } from '../ui/Sidebar';
import { showError } from '../ui/alerts';
import { BackupSection } from '../ui/BackupSection';
import { List, ListRow } from '../ui/List';
import { Segmented } from '../ui/Pickers';
import { Screen } from '../ui/Screen';
import { Muted, Section } from '../ui/Section';
import { useSettings } from '../ui/store';

const APPEARANCE: { value: 'day' | 'night' | 'system'; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
  { value: 'system', label: 'Auto' },
];

export default function SettingsScreen() {
  const openMenu = useSidebar();
  const { settings, update } = useSettings();
  const { directory, email, verifiedAt, refresh } = useAccount();
  const member = directory?.membership;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      {member && <Section title="Your account">
        <List>
          <ListRow icon="person-outline" title={member.name} subtitle={email ?? undefined} onPress={openMenu} />
          <ListRow icon="business-outline" title={member.companyName}
            subtitle={[member.crewName, member.role === 'crew-boss' ? 'Crew boss' : 'Planter'].join(' · ')} onPress={openMenu} />
          <ListRow icon="refresh-outline" title="Refresh field access"
            subtitle={'Offline access until ' + new Date(verifiedAt + offlineWindow(member.role)).toLocaleString()}
            onPress={() => refresh().catch(e => showError('Could not refresh field access', e))} />
        </List>
        <Muted>Your company manages your crew and role. Refresh before heading out of coverage.</Muted>
      </Section>}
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
      <DataNotice />
      {settings ? <Muted>Device ID: {settings.deviceId}</Muted> : null}
    </Screen>
  );
}
