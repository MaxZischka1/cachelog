import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { planterChanges } from '../../core/plan/planterChanges';
import { useVersions } from '../../ui/store';
import { readersFor } from '../../core/tally/receipts';
import { useSendUpdates } from '../../ui/hooks/useSendUpdates';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { polygonAreaHa, today } from '../../core/plan';
import { formatCount, pieceStatuses } from '../../core/tally';
import type { PieceStatus } from '../../core/types';
import { showError } from '../../ui/alerts';
import { Button } from '../../ui/Button';
import { fmtDateTime, fmtDay, fmtHa } from '../../ui/format';
import { useImportFlow } from '../../ui/hooks/useImportFlow';
import { useLogWriter } from '../../ui/hooks/useLogWriter';
import { usePlanterData } from '../../ui/hooks/usePlanter';
import { Segmented } from '../../ui/Pickers';
import { BlockMap } from '../../map';
import { blockDestination, openDirections } from '../../ui/directions';
import { usePins } from '../../ui/pins';
import { hazardLines } from '../../ui/safety';
import { TabContent } from '../../ui/planter/TabContent';
import { TopBar } from '../../ui/planter/TopBar';
import { EmptyState } from '../../ui/Section';
import { makeStyles, useColors } from '../../ui/appearance';
import { List, ListRow } from '../../ui/List';
import { font, radii, spacing, tabular, touch, typo } from '../../ui/theme';

const STATUS: { label: string; value: PieceStatus }[] = [
  { label: 'Not started', value: 'not-started' },
  { label: 'Planting', value: 'in-progress' },
  { label: 'Done', value: 'complete' },
];

/** The crew boss's plan for today: my piece and its spec, the boss's notes, my cache, hazards. */
export default function Plan() {
  return <TabContent><PlanContent /></TabContent>;
}

function PlanContent() {
  const colors = useColors();
  const styles = useStyles();
  const d = usePlanterData();
  const pins = usePins(d.blockId);
  const flow = useImportFlow();
  const { data: versions } = useVersions(d.blockId);
  const previous = versions?.filter((v) => v.blockId === d.blockId && v.version < (d.latest?.version ?? 0) && v.content.day <= (d.plan?.day ?? today())).at(-1);
  const changes = useMemo(() => previous && d.plan && d.planter
    ? planterChanges(previous.content, d.plan, d.planter.id) : [], [previous, d.plan, d.planter]);
  const updates = useSendUpdates(d.blockId);
  const [saving, setSaving] = useState(false);
  // "bagup" when the planter came from the Bag-up tab's confirm prompt: confirming sends them back.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { add } = useLogWriter(d.blockId, today());

  if (d.loading) return <View style={styles.screen} />;
  if (!d.block || !d.latest || !d.plan) {
    return (
      <View style={styles.screen}>
        <TopBar back title="Plan" />
        <EmptyState title="No plan yet" message="Connect to download your assignment, or open a shared plan from your crew boss.">
          <Button title="Open plan file" size="big" busy={flow.busy} onPress={flow.pick} style={styles.wide} />
        </EmptyState>
      </View>
    );
  }

  const plan = d.plan;
  const piece = d.piece;
  const rx = piece?.prescription;
  const status: PieceStatus = piece ? pieceStatuses(plan, pins.log)[piece.id] ?? 'not-started' : 'not-started';
  const localDay = today();
  const notes = [plan.notes?.trim(), piece?.notes?.trim(), d.cache?.notes ? `${d.cache.name}: ${d.cache.notes.trim()}` : undefined].filter((n): n is string => !!n);
  const hazards = hazardLines(plan.hazards, pins.open);
  const dest = blockDestination(pins.open.map((s) => s.pin), piece);
  // Trees at the cache that the piece's prescription doesn't call for: worth a word with the boss.
  const offSpec = rx?.species?.length && d.cache ? d.cache.trees.filter((t) => t.count > 0 && !rx.species!.includes(t.species)).map((t) => t.species) : [];
  const openMap = () => router.navigate(d.cache ? { pathname: '/planter/map', params: { showCache: String(Date.now()) } } : '/planter/map');

  const setStatus = async (next: PieceStatus) => {
    if (!piece || next === status) return;
    try {
      await add('piece-status', { pieceId: piece.id, status: next });
    } catch (e) {
      showError('Could not save the status', e);
    }
  };

  return (
    <View style={styles.screen}>
      <TopBar back title="Plan" subtitle={`${fmtDay(plan.day)} · ${d.block.name} · v${d.latest.version}`} blockId={d.blockId} />
      <ScrollView contentContainerStyle={styles.content}>
        {plan.day !== localDay ? (
          <View style={styles.warn}>
            <Ionicons name="alert-circle" size={22} color={colors.warning} />
            <Text style={styles.warnText}>{plan.day > localDay ? `Upcoming shift · ${fmtDay(plan.day)}` : `This plan was for ${fmtDay(plan.day)}. Check with your crew boss for today’s plan.`}</Text>
          </View>
        ) : null}

        {hazards.length ? (
          <View style={[styles.card, styles.hazards]}>
            <Text style={[styles.cardTitle, { color: colors.danger }]}>Hazards</Text>
            {hazards.map((text, i) => (
              <View key={i} style={styles.hazard}>
                <Ionicons name="warning" size={20} color={colors.danger} />
                <Text style={styles.hazardText}>{text}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Where you are planting today, before any words: tap for the full map. */}
        <View style={styles.mapWrap}>
          <BlockMap
            block={d.block}
            plan={plan}
            highlightIds={[piece?.id, d.cache?.id].filter((id): id is string => !!id)}
            pins={pins.mapPins}
            showUserLocation={false}
            style={styles.map}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Open the map" onPress={openMap}
            style={({ pressed }) => [styles.mapOpen, pressed && styles.pressed]}>
            <Ionicons name="expand-outline" size={18} color={colors.primaryText} />
            <Text style={styles.mapOpenText}>Open map</Text>
          </Pressable>
        </View>

        {previous && changes.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Changes since v{previous.version}</Text>
            {changes.map((change, i) => <Text key={i} style={styles.note}>{change.text}</Text>)}
          </View>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{d.planter?.name ?? 'Your assignment'}</Text>
          <Text accessibilityRole="header" style={styles.pieceName}>{piece?.name ?? (d.cache ? 'Start at your cache' : 'No assignment yet')}</Text>
          {piece ? <Text style={styles.muted}>{fmtHa(polygonAreaHa(piece.polygon))}</Text> : null}
          {!piece && !d.cache ? <Text style={styles.muted}>Check with your crew boss.</Text> : null}
          {rx && (rx.densityPerHa || rx.spacingM || rx.species?.length) ? (
            <View style={styles.spec}>
              {rx.densityPerHa ? <Spec label="Trees / ha" value={formatCount(rx.densityPerHa)} /> : null}
              {rx.spacingM ? <Spec label="Spacing" value={String(rx.spacingM)} unit="m" /> : null}
              {rx.species?.length ? <Spec label="Species" value={rx.species.join(', ')} /> : null}
            </View>
          ) : null}
          {offSpec.length ? (
            <View style={styles.warn}>
              <Ionicons name="alert-circle" size={22} color={colors.warning} />
              <Text style={styles.warnText}>{d.cache!.name} has {offSpec.join(', ')}, but {piece?.name ?? 'your piece'} calls for {rx!.species!.join(', ')}. Check with {d.latest.author} before you bag up.</Text>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityHint={d.cache ? 'Centers the map on your cache' : 'Opens the map'}
            onPress={openMap}
            style={({ pressed }) => [styles.cacheRow, pressed && styles.pressed]}>
            <Ionicons name="cube-outline" size={24} color={colors.text} />
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{d.cache?.name ?? 'No cache assigned'}</Text>
              {d.radioAssignment ? <Text style={styles.muted}>Radio v{d.radioAssignment.version}</Text> : null}
              {d.cache?.trees.length ? <Text style={styles.muted}>{d.cache.trees.map((t) => `${formatCount(t.count)} ${t.species}`).join(' · ')}</Text> : null}
            </View>
            <Ionicons name="map-outline" size={22} color={colors.primaryInk} />
          </Pressable>
        </View>

        {notes.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>From {d.latest.author}</Text>
            {notes.map((n, i) => (
              <Text key={i} style={styles.note}>
                {n}
              </Text>
            ))}
          </View>
        ) : null}

        {d.planter && plan.day >= localDay && !pins.loading ? (
          <View style={styles.gap}>
            {readersFor(d.latest, pins.log).has(d.planter.id) ? (
              <>
                <Text style={styles.rowTitle}>Confirmed on this phone · v{d.latest.version}</Text>
                <Text style={styles.muted}>Send your day so your crew boss can see the confirmation.</Text>
                <Button title="Share my day as a file" variant="secondary" busy={updates.sending} onPress={updates.send} />
              </>
            ) : (
              <Button title={`Tell ${d.latest.author} I’ve read it`} subtitle={`Plan version ${d.latest.version}`} busy={saving} onPress={async () => {
                if (!d.planter || !d.latest) return;
                setSaving(true);
                try {
                  await add('plan-read', { planterId: d.planter.id, version: d.latest.version, publishedAt: d.latest.publishedAt });
                  if (from === 'bagup') {
                    router.setParams({ from: '' });
                    router.navigate({ pathname: '/planter/log', params: { confirmed: `${d.latest.version}.${Date.now()}` } });
                  }
                } catch (error) {
                  showError('Could not save confirmation', error);
                } finally {
                  setSaving(false);
                }
              }} />
            )}
          </View>
        ) : null}
        {piece ? (
          <View style={styles.gap}>
            <Text style={styles.sectionTitle}>Piece status</Text>
            <Segmented options={STATUS} value={status} onChange={setStatus} />
          </View>
        ) : null}
        <List>
          {dest ? <ListRow icon="navigate-outline" title="Directions to the block" subtitle={`${dest.label} · Opens Maps`}
            onPress={() => openDirections(dest).catch((e) => showError('Could not open Maps', e))} /> : null}
          <ListRow icon="flag-outline" title="Crew pins" subtitle={pins.open.length ? `${pins.open.length} open on the block` : 'Flag wasps, low caches or no-plant areas'} onPress={() => router.push(`/pins?blockId=${d.blockId}`)} />
          <ListRow icon="radio-outline" title="Crew radio" onPress={() => router.push(`/mesh?blockId=${d.blockId}`)} />
        </List>
        <List>
          <ListRow icon="folder-open-outline" title={flow.busy ? 'Opening plan…' : 'Open plan file'} disabled={flow.busy} onPress={flow.pick} />
        </List>
        <Text style={styles.meta}>Plan v{d.latest.version} · Published {fmtDateTime(d.latest.publishedAt)} by {d.latest.author}</Text>
      </ScrollView>
    </View>
  );
}

function Spec({ label, value, unit }: { label: string; value: string; unit?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.specItem}>
      <Text style={styles.specLabel}>{label}</Text>
      <Text style={styles.specValue}>
        {value}
        {unit ? <Text style={styles.specUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  flex: { flex: 1 },
  gap: { gap: spacing.sm },
  wide: { alignSelf: 'stretch' },
  pressed: { opacity: 0.8 },
  muted: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },

  warn: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.warningBg, borderRadius: radii.control, padding: spacing.md },
  warnText: { flex: 1, fontSize: font.body, color: colors.text, fontWeight: '600' },

  pieceName: { ...typo.display, color: colors.text },
  mapWrap: { height: 220, borderRadius: radii.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight },
  map: { flex: 1 },
  mapOpen: {
    position: 'absolute', right: spacing.sm, bottom: spacing.sm, minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.primary,
  },
  mapOpenText: { ...typo.label, color: colors.primaryText },

  spec: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.sm },
  specItem: { flexGrow: 1, flexBasis: 84, gap: 3 },
  specLabel: { fontSize: font.small - 1, color: colors.textMuted },
  specValue: { fontSize: font.large + 2, fontWeight: '700', color: colors.text, ...tabular },
  specUnit: { fontSize: font.small, fontWeight: '600', color: colors.textMuted },

  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.borderLight, padding: spacing.lg, gap: spacing.sm },
  cardTitle: { fontSize: font.small, fontWeight: '600', color: colors.textMuted },
  note: { fontSize: font.body, lineHeight: 23, color: colors.text, fontWeight: '500' },

  cacheRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  rowTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },

  hazards: { backgroundColor: colors.dangerBg, borderColor: colors.danger },
  hazard: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  hazardText: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text },

  sectionTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  meta: { fontSize: font.small - 1, color: colors.textFaint, textAlign: 'center' },
}));
