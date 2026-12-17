import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { bearingDeg, compass, distanceM } from '../core/plan';
import type { LngLat } from '../core/types';
import type { MapPin } from '../map';
import { useUserLocation } from '../map';
import { showError } from '../ui/alerts';
import { Button } from '../ui/Button';
import { fmtDistance, fmtLngLat, phoneIn } from '../ui/format';
import { openDirections, openDirectionsTo } from '../ui/directions';
import { positionMessage } from '../ui/safety';
import { MapPreview } from '../ui/MapPreview';
import { Screen } from '../ui/Screen';
import { EmptyState } from '../ui/Section';
import { fieldPlan, blockForVersion } from '../core/fieldSync';
import { today } from '../core/plan/ids';
import { useStoreQuery, useSettings } from '../ui/store';
import { makeStyles } from '../ui/appearance';
import { font, radius, spacing } from '../ui/theme';

/** Emergency card. Works offline: everything comes from the local block. */
export default function EmergencyScreen() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ blockId?: string }>();
  const { settings } = useSettings();
  const blockId = params.blockId || settings?.activeBlockId;
  const day = today();
  const { data: block } = useStoreQuery(async store => {
    if (!blockId || !settings) return null;
    if (settings.role === 'crew-boss') return store.getBlock(blockId);
    const current = await fieldPlan(store, blockId, day);
    return current ? blockForVersion(store, blockId, current.version) : null;
  }, [blockId, day, settings?.role], { ignoreLog: true });
  const loc = useUserLocation();

  if (!block) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Emergency' }} />
        <EmptyState title="No block selected" message="Open a block (or import a plan) to see its emergency info. Call for help on the radio." />
      </Screen>
    );
  }
  const e = block.emergency;
  const where = (p?: LngLat) => {
    if (!p) return 'Not set';
    if (!loc.position) return fmtLngLat(p);
    const d = distanceM(loc.position, p);
    return `${fmtDistance(d)} ${compass(bearingDeg(loc.position, p))}  ·  ${fmtLngLat(p)}`;
  };

  const hospitalPhone = phoneIn(e.nearestHospital);
  const sharePlace = (label: string, p: LngLat) =>
    Share.share({ message: `${block.name} ${label}: ${fmtLngLat(p)}` }).catch((err) => showError('Could not share', err));
  const go = (label: string, p: LngLat) => openDirections({ position: p, label }).catch((err) => showError('Could not open Maps', err));

  // Where the muster point and helipad sit on the block, for anyone who reads maps faster than numbers.
  const places: MapPin[] = [];
  if (e.musterPoint) places.push({ id: 'muster', position: e.musterPoint, label: 'Muster point', tone: 'info' });
  if (e.helipad) places.push({ id: 'helipad', position: e.helipad, label: 'Helipad', tone: 'danger' });

  return (
    <Screen>
      <Stack.Screen options={{ title: `Emergency · ${block.name}` }} />
      {/* Red is kept for this one header, so it still means "act now". */}
      <View style={styles.header}>
        <Text style={styles.headerText}>Radio channel</Text>
        <Text style={styles.channel}>{e.radioChannel || 'Not set'}</Text>
        <Button title="Call 911" variant="danger" size="big" onPress={() => Linking.openURL('tel:911').catch((err) => showError('Could not start the call', err))} />
      </View>

      <View style={styles.me}>
        <Text style={styles.label}>My position (read this out on the radio)</Text>
        <Text style={styles.value}>
          {loc.position ? `${fmtLngLat(loc.position)}${loc.accuracyM != null ? `  ±${Math.round(loc.accuracyM)} m` : ''}` : loc.permission === 'denied' ? 'Location is off' : 'Waiting for GPS…'}
        </Text>
        {loc.position ? (
          <Button title="Copy or send my position" variant="secondary"
            onPress={() => Share.share({ message: positionMessage(block.name, loc.position!, loc.accuracyM) }).catch((err) => showError('Could not share your position', err))} />
        ) : loc.permission === 'denied' ? (
          <Button title="Turn on location" variant="secondary" onPress={() => Linking.openSettings().catch((err) => showError('Could not open Settings', err))} />
        ) : null}
      </View>

      {places.length ? <MapPreview block={block} plan={null} pins={places} /> : null}
      <Place label="Muster point" where={e.musterPoint} distance={where(e.musterPoint)} onGo={go} onShare={sharePlace} />
      <Place label="Helipad" where={e.helipad} distance={where(e.helipad)} onGo={go} onShare={sharePlace} />
      <Item label="Nearest hospital" value={e.nearestHospital || 'Not set'}>
        {e.nearestHospital ? (
          <View style={styles.actions}>
            {hospitalPhone ? <Button title="Call hospital" style={styles.action} onPress={() => Linking.openURL(`tel:${hospitalPhone}`).catch((err) => showError('Could not start the call', err))} /> : null}
            <Button title="Directions" variant="secondary" style={styles.action} onPress={() => openDirectionsTo(e.nearestHospital!).catch((err) => showError('Could not open Maps', err))} />
          </View>
        ) : null}
      </Item>
      <Item label="Evacuation route" value={e.evacRoute || 'Not set'} />
      {e.notes ? <Item label="Notes" value={e.notes} /> : null}
    </Screen>
  );
}

function Place({ label, where: p, distance, onGo, onShare }: {
  label: string; where?: LngLat; distance: string; onGo: (label: string, p: LngLat) => void; onShare: (label: string, p: LngLat) => void;
}) {
  const styles = useStyles();
  return (
    <Item label={label} value={distance}>
      {p ? (
        <View style={styles.actions}>
          <Button title="Directions" style={styles.action} onPress={() => onGo(label, p)} />
          <Button title="Copy or send" variant="secondary" style={styles.action} onPress={() => onShare(label, p)} />
        </View>
      ) : null}
    </Item>
  );
}

function Item({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.item}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { backgroundColor: colors.dangerBg, borderRadius: radius, borderWidth: 1.5, borderColor: colors.danger, padding: spacing.lg, gap: spacing.sm },
  headerText: { fontSize: font.body, fontWeight: '700', color: colors.danger },
  channel: { fontSize: font.huge, fontWeight: '800', color: colors.text },
  item: { backgroundColor: colors.surface, borderRadius: radius, padding: spacing.lg, gap: spacing.xs },
  label: { fontSize: font.body, fontWeight: '700', color: colors.textMuted },
  value: { fontSize: font.large, fontWeight: '800', color: colors.text },
  me: { backgroundColor: colors.surface, borderRadius: radius, padding: spacing.lg, gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
}));
