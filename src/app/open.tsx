import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { arrivalsFor, summarizeArrivals, type Arrival } from '../ui/arrivals';
import { batchSummary } from '../ui/batchImport';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { FirstRun } from '../ui/FirstRun';
import { fmtTime } from '../ui/format';
import { useImportFlow } from '../ui/hooks/useImportFlow';
import { Screen } from '../ui/Screen';
import { Body, Flag, Muted } from '../ui/Section';
import { useSettings, useStore } from '../ui/store';
import { makeStyles, useColors } from '../ui/appearance';
import { font } from '../ui/theme';

function line(a: Arrival): string {
  const o = a.outcome;
  if (o.kind === 'skipped') return `${fmtTime(a.at)}  ${a.name}: not saved, ${o.why}`;
  const pins = o.pins ? ` (includes ${o.pins} pin${o.pins === 1 ? '' : 's'})` : '';
  return o.added > 0
    ? `${fmtTime(a.at)}  ${o.author}: ${o.added} new entr${o.added === 1 ? 'y' : 'ies'} for ${o.blockName}${pins}`
    : `${fmtTime(a.at)}  ${o.author}: nothing new, already on this phone`;
}

/**
 * Landing screen for a file opened from outside the app.
 * A crew update is saved the moment it arrives and shows up in the running list here, so a dozen
 * AirDrops make one list instead of a dozen alerts. Anything else is imported as before, from home.
 */
export default function OpenFile() {
  const colors = useColors();
  const styles = useStyles();
  const navigation = useNavigation();
  const { uri } = useLocalSearchParams<{ uri?: string }>();
  const { settings, loading, save } = useSettings();
  const flow = useImportFlow();
  const handled = useRef<string | null>(null);
  const [showing, setShowing] = useState(false);
  const crewArrivals = arrivalsFor(useStore());
  const arrivals = useSyncExternalStore(crewArrivals.subscribe, crewArrivals.snapshot, crewArrivals.snapshot);

  const home = settings?.role === 'crew-boss' ? '/boss' : '/planter';

  useEffect(() => {
    if (loading || handled.current === (uri ?? '')) return;
    // Saving the setup form refreshes useSettings. Only then consume the incoming URL.
    if (!settings) {
      if (!uri) router.replace('/');
      return;
    }
    handled.current = uri ?? '';
    if (!uri) {
      router.replace(home);
      return;
    }
    setShowing(false);
    // Put home underneath so the import's own navigation (dismissTo) has somewhere to land.
    flow
      .open(uri, () => router.replace(home))
      .then((kind) => setShowing(kind === 'arrival'))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, settings, uri]);

  /** Back to where the person was. A file opened while this list was up can leave more than one of these on the stack. */
  const done = () => {
    const routes = navigation.getState()?.routes ?? [];
    let here = 0;
    while (here < routes.length && routes[routes.length - 1 - here].name === 'open') here += 1;
    if (here < routes.length) router.dismiss(Math.max(here, 1));
    else {
      if (here > 1) router.dismiss(here - 1);
      router.replace(home);
    }
  };

  if (!loading && !settings && uri) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <FirstRun openingFile save={save} onSaved={() => {}} />
      </>
    );
  }

  if (!showing && arrivals.items.length === 0) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Opening file' }} />
        <ActivityIndicator size="large" color={colors.primaryInk} />
        <Text style={styles.text}>Opening the file…</Text>
      </Screen>
    );
  }

  const { title, message } = batchSummary(summarizeArrivals(arrivals.items));
  const problems = arrivals.items.filter((a) => a.outcome.kind === 'skipped').length;
  return (
    <Screen footer={<Button title="Done" size="big" onPress={done} />}>
      <Stack.Screen options={{ title: 'Crew files received' }} />
      {problems ? <Flag text={`${problems} file${problems === 1 ? '' : 's'} not saved`} /> : null}
      <Card title={title} tone={problems ? 'warning' : 'ok'}>
        <Body>{message || 'Saving…'}</Body>
        {arrivals.saving ? <Muted>Saving {arrivals.saving} more…</Muted> : null}
      </Card>
      <Muted>Each file is saved on this phone as soon as it arrives. This list covers files opened from AirDrop or Files since Cachelog was started today.</Muted>
      {arrivals.items.map((a) => (
        <Text key={a.id} style={styles.line}>{line(a)}</Text>
      ))}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  text: { fontSize: font.body, color: colors.text, textAlign: 'center' },
  line: { fontSize: font.body, color: colors.text },
}));
