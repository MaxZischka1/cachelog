import { DataNotice } from '../ui/DataNotice';
import { router, Stack } from 'expo-router';
import React from 'react';
import { Switch } from 'react-native';
import { setLocationAllowed, useLocationAllowed } from '../map/locationPrivacy';
import { useAccount } from '../ui/accountContext';
import { useSidebar } from '../ui/Sidebar';
import { showError } from '../ui/alerts';
import { BackupSection } from '../ui/BackupSection';
import { OnlineBackup } from '../ui/OnlineBackup';
import { List, ListRow } from '../ui/List';
import { Segmented } from '../ui/Pickers';
import { Screen } from '../ui/Screen';
import { Muted, Section } from '../ui/Section';
import { useSettings } from '../ui/store';
import { fmtDateTime } from '../ui/format';

const APPEARANCE: { value: 'day' | 'night' | 'system'; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
  { value: 'system', label: 'Auto' },
];

export default function SettingsScreen() {
  const allowGPS = useLocationAllowed();
  const openMenu = useSidebar();
  const { settings, update } = useSettings();
  const { directory, email, verifiedAt, refresh, signInNeeded, accessFresh } = useAccount();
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
            subtitle={signInNeeded ? 'Sign in again to sync. Your saved work stays on this phone.'
              : (accessFresh ? 'Checked ' : 'Not checked since ') + fmtDateTime(new Date(verifiedAt).toISOString())}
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
      <Section title="Location privacy">
        <List>
          <ListRow icon="location-outline" title="Use my location" subtitle="All accounts on this device"
            accessory={<Switch accessibilityLabel="Use my location on this device"
              accessibilityHint="Controls GPS and compass use, including the emergency screen."
              value={allowGPS} onValueChange={next => {
                try { setLocationAllowed(next); }
                catch {
                  showError('Could not save location preference', new Error(next
                    ? 'Location stays off. Check available storage and try again.'
                    : 'Location is off for this session. For lasting protection, turn off location for Flagline in device settings.'));
                }
              }} />} />
        </List>
        <Muted>{allowGPS
          ? 'With device permission, Flagline uses GPS and compass while open for maps, pins and emergency coordinates.'
          : 'GPS and compass are off, including on the emergency screen. You can still view maps, place pins by hand and read saved emergency details.'}</Muted>
        <Muted>Turning this off keeps saved pins. Online maps still request tiles for the area you view.</Muted>
      </Section>
      {settings && member ? <OnlineBackup /> : null}
      {settings ? <BackupSection /> : null}
      <DataNotice />
      {settings ? <Muted>Device ID: {settings.deviceId}</Muted> : null}
    </Screen>
  );
}
