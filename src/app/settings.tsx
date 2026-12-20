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
import { LearnMore } from '../ui/LearnMore';
import { useColors } from '../ui/appearance';
import { useSettings } from '../ui/store';
import { usePreviousWorkspaces } from '../ui/hooks/usePreviousWorkspaces';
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
  const colors = useColors();
  const { directory, email, verifiedAt, refresh, signInNeeded, accessFresh } = useAccount();
  const member = directory?.membership;
  const previous = usePreviousWorkspaces();
  const earlier = previous?.found.reduce((n, w) => n + w.entries, 0) ?? 0;
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings', headerLargeTitle: true }} />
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
      {earlier > 0 || previous?.unreadable ? (
        <List>
          <ListRow icon="archive-outline" title="Records from a previous crew"
            subtitle={earlier ? `${earlier} of your entries from an earlier crew or role` : 'An older records file needs a look'}
            onPress={() => router.push('/previous-records')} />
        </List>
      ) : null}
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
            accessory={<Switch trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel="Use my location on this device"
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
        <Muted>{allowGPS ? 'Used for maps, pins and your emergency position while Flagline is open.' : 'Off everywhere, including the emergency screen.'}</Muted>
        <LearnMore>
          <Muted>{allowGPS
            ? 'Flagline needs the phone’s location permission too. It uses GPS and the compass only while the app is open.'
            : 'You can still view maps, place pins by hand and read saved emergency details.'} Turning this off keeps saved pins. Online maps still request tiles for the area you view.</Muted>
        </LearnMore>
      </Section>
      {settings && member ? <OnlineBackup /> : null}
      {settings ? <BackupSection /> : null}
      <DataNotice />
      {settings ? <Muted>Device ID: {settings.deviceId}</Muted> : null}
    </Screen>
  );
}
