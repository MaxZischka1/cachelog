import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bearingDeg, centroid, compass, distanceM, pointInPolygon } from '../../../core/plan';
import type { ID } from '../../../core/types';
import { useUserLocationInternal } from '../../../map/useUserLocation';
import { BlockMap } from '../../../map';
import { fmtDistance, fmtInt } from '../../../ui/format';
import { Button } from '../../../ui/Button';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { usePlanterData } from '../../../ui/hooks/usePlanter';
import { usePins } from '../../../ui/pins';
import { EmptyState } from '../../../ui/Section';
import { TabContent } from '../../../ui/planter/TabContent';
import { TopBar } from '../../../ui/planter/TopBar';
import { makeStyles } from '../../../ui/appearance';
import { font, radii, spacing } from '../../../ui/theme';

/** Offline map with my piece and cache highlighted, caches labelled with counts, and where I am. */
export default function PlanterMap() {
  return <TabContent><PlanterMapContent /></TabContent>;
}

function PlanterMapContent() {
  const styles = useStyles();
  const d = usePlanterData();
  const { showCache } = useLocalSearchParams<{ showCache?: string }>();
  // The distance card and map use the same foreground location fix.
  // Native tabs mount eagerly. Only request GPS while the planter is viewing a plan.
  const focused = useIsFocused();
  const loc = useUserLocationInternal(focused && !!d.plan && !!d.block);
  const pins = usePins(d.blockId);
  const insets = useSafeAreaInsets();
  const flow = useImportFlow();

  const highlightIds = useMemo(() => [d.piece?.id, d.cache?.id].filter((x): x is ID => !!x), [d.piece, d.cache]);
  const cacheLabels = useMemo(() => {
    const out: Record<ID, string> = {};
    for (const c of d.plan?.caches ?? []) out[c.id] = `${fmtInt(c.trees.reduce((s, t) => s + t.count, 0))} trees`;
    return out;
  }, [d.plan]);

  if (!d.block || !d.plan) {
    return (
      <View style={[styles.flex, styles.bg]}>
        <TopBar title="Map" />
        <EmptyState title={d.upcoming ? 'Your next shift is saved' : 'No active map'} message={d.upcoming ? 'Preview your upcoming shift on Plans. The map opens on the day of the shift.' : 'Connect to download your plan and map or open a shared file.'}>
          <Button title="View plans" variant="secondary" onPress={() => router.navigate('/planter')} />
          <Button title="Open plan file" size="big" busy={flow.busy} onPress={flow.pick} />
        </EmptyState>
      </View>
    );
  }

  const lines: string[] = [];
  let heading = d.piece?.name ?? d.block.name;
  if (loc.position) {
    if (d.piece && d.piece.polygon.length >= 3) {
      heading = pointInPolygon(loc.position, d.piece.polygon)
        ? `In ${d.piece.name}`
        : `${d.piece.name} · ${dir(loc.position, centroid(d.piece.polygon))}`;
    }
    if (d.cache) lines.push(`${d.cache.name}: ${dir(loc.position, d.cache.position)}`);
  } else {
    if (d.cache) lines.push(d.cache.name);
    lines.push(loc.permission === 'denied' ? 'GPS off · Enable in Settings' : 'Waiting for GPS…');
  }

  return (
    <View style={styles.flex}>
      <BlockMap
        key={showCache ?? 'block'}
        block={d.block}
        plan={d.plan}
        highlightIds={highlightIds}
        cacheLabels={cacheLabels}
        cacheTarget={d.cache?.position}
        startAtCache={!!showCache}
        pins={pins.mapPins}
        showUserLocation
        userLocation={loc}
        contentInsets={{ top: insets.top + (lines.length > 1 ? 104 : 82) }}
        style={styles.flex}
      />
      <View style={[styles.card, { top: insets.top + spacing.sm }]} pointerEvents="none">
        <Text style={styles.cardTitle}>{heading}</Text>
        {lines.map((l, i) => (
          <Text key={i} style={styles.line}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

function dir(from: [number, number], to: [number, number]): string {
  return `${fmtDistance(distanceM(from, to))} ${compass(bearingDeg(from, to))}`;
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  card: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: 2,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  bg: { backgroundColor: colors.bg },
  cardTitle: { fontSize: font.large, fontWeight: '800', color: colors.text },
  line: { fontSize: font.body, fontWeight: '700', color: colors.text },
}));
