import { SyncStatus, useCloudSync } from '../../../ui/CloudSync';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useCanGoBack, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { today } from '../../../core/plan';
import { dayProgress } from '../../../core/tally';
import { blockHomeAction, canPlanTomorrow } from '../../../ui/blockHome';
import { Button } from '../../../ui/Button';
import { List, ListRow } from '../../../ui/List';
import { fmtDateTime, fmtDay, shiftDay } from '../../../ui/format';
import { useConfirmations } from '../../../ui/hooks/useConfirmations';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { usePlanDraft } from '../../../ui/hooks/usePlanDraft';
import { usePins } from '../../../ui/pins';
import { TodayCard } from '../../../ui/plan/TodayCard';
import { Screen } from '../../../ui/Screen';
import { EmptyState } from '../../../ui/Section';
import { useSettings, useVersions } from '../../../ui/store';
import { makeStyles, useColors } from '../../../ui/appearance';
import { radii, spacing, touch, typo } from '../../../ui/theme';

/** Crew boss block home: where the plan and the day stand, then places to go. A big button only while editing. */
export default function BlockHome() {
  const styles = useStyles();
  const canGoBack = useCanGoBack();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const { block, latest, draft, changes, dirty, loading } = usePlanDraft(blockId);
  const confirmations = useConfirmations(blockId, latest);
  const pins = usePins(blockId);
  const flow = useImportFlow();
  const { data: versions } = useVersions(blockId);
  const { settings } = useSettings();
  const base = `/boss/${blockId}`;
  const now = today();
  const sync = useCloudSync();
  // Published online at least once: planter phones send counts, pins and piece status here.
  const online = sync.delivered[blockId] !== undefined;
  const progress = useMemo(
    () => (versions && !pins.loading ? dayProgress(versions, pins.log, blockId, now, settings?.deviceId) : null),
    [versions, pins.loading, pins.log, blockId, now, settings?.deviceId],
  );

  if (loading) return <Screen>{null}</Screen>;
  if (!block) return <Screen><EmptyState title="Block not found"><Button title="All blocks" onPress={() => router.dismissTo('/boss')} /></EmptyState></Screen>;

  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const action = blockHomeAction({ publishedDay: latest?.content.day, dirty });
  const confirmed = confirmations.roster.length - confirmations.awaiting.length;
  const next = action === 'publish'
    ? { title: `Publish ${n(changes.length, 'change')}`, subtitle: draft ? `Plan for ${fmtDay(draft.content.day)}` : '', to: 'review' }
    : action === 'plan-first'
      ? { title: 'Plan the first day', subtitle: 'Draw areas, drop caches, add your crew', to: 'plan' }
      : undefined;
  const stale = !!latest && latest.content.day < now;
  // A second day is being drafted: today's published plan still needs a way to change.
  const draftingAnotherDay = !!latest && !!draft && dirty && !stale && draft.content.day !== latest.content.day;
  const showPins = () => router.push(`/pins?blockId=${blockId}`);
  const showDetails = () => router.push(`/boss/block-form?blockId=${blockId}`);

  return (
    <Screen style={styles.content}>
      <Stack.Screen options={{
        title: block.name,
        headerTitleStyle: { fontSize: 16, fontWeight: '700' },
        headerLeft: canGoBack ? undefined : () => (
          <Pressable accessibilityRole="button" accessibilityLabel="All blocks"
            style={styles.back} onPress={() => router.replace('/boss')}>
            <Ionicons name="chevron-back" size={24} color={styles.meta.color} />
          </Pressable>
        ),
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Emergency"
            style={({ pressed }) => [styles.sos, pressed && styles.pressed]} onPress={() => router.push(`/emergency?blockId=${blockId}`)}>
            <Text style={styles.sosText}>Emergency</Text>
          </Pressable>
        ),
      }} />

      <View style={styles.overview}>
        <Text style={[styles.label, stale && styles.stale]}>
          {latest ? `${stale ? 'OLD PLAN' : latest.content.day === now ? 'TODAY' : 'UPCOMING'}  ·  V${latest.version}` : 'UNPUBLISHED'}
        </Text>
        <Text style={styles.big}>{latest ? fmtDay(latest.content.day) : block.name}</Text>
        {latest ? (
          <>
            <Text style={styles.meta}>Published {fmtDateTime(latest.publishedAt)}{latest.message ? ` · “${latest.message}”` : ''}</Text>
            {confirmations.roster.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityHint="Open plan sharing and confirmations"
                style={({ pressed }) => [styles.confirm, pressed && styles.pressed]} onPress={() => router.push(`${base}/share`)}>
                <View style={styles.confirmRow}>
                  <Text style={styles.confirmText}>{confirmations.loaded ? `${confirmed} of ${confirmations.roster.length} planters confirmed` : 'Checking confirmations…'}</Text>
                  <Ionicons name="chevron-forward" color={styles.confirmText.color} size={18} />
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${100 * confirmed / confirmations.roster.length}%` }]} />
                </View>
              </Pressable>
            ) : <Text style={styles.meta}>No planters on this plan</Text>}
          </>
        ) : <Text style={styles.meta}>{block.layers.length ? n(block.layers.length, 'map layer') : 'Add a map in Map layers or start with a blank plan.'}</Text>}
      </View>

      {next ? <Button size="big" title={next.title} subtitle={next.subtitle} onPress={() => router.push(`${base}/${next.to}`)} /> : null}
      {latest && <SyncStatus blockId={blockId} />}
      {draftingAnotherDay ? <Button variant="secondary" title={`Change the published plan (v${latest.version})`} onPress={() => router.push(`${base}/quick`)} /> : null}

      {/* The daytime jobs, biggest and first. */}
      <View style={styles.tiles}>
        {latest ? <Tile large icon="cube-outline" title="Log drop" detail="Trees delivered" onPress={() => router.push(`${base}/drops`)} />
          : <Tile large icon="layers-outline" title="Map layers" detail="Add a block map" onPress={() => router.push(`${base}/layers`)} />}
        <Tile large icon="download-outline" title="Open crew files" detail="Select one or more" disabled={flow.busy} onPress={flow.pickMany} />
      </View>

      {progress ? <TodayCard day={now} progress={progress} online={online} lastSync={sync.last} onPins={showPins} onPieces={() => router.push(`${base}/tallies`)} /> : null}

      <View style={styles.tiles}>
        {action !== 'plan-first' ? (
          <Tile
            icon="map"
            title={stale && !dirty ? 'Plan today' : 'Edit plan'}
            onPress={() => router.push(stale && !dirty ? { pathname: '/boss/[blockId]/plan', params: { blockId, day: now } } : `${base}/plan`)}
          />
        ) : null}
        {canPlanTomorrow({ publishedDay: latest?.content.day, dirty, today: now }) ? (
          <Tile icon="calendar" title="Plan tomorrow" onPress={() => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, day: shiftDay(now, 1) } })} />
        ) : null}
        {latest ? <Tile
          icon="share"
          title="Plan delivery"
          detail={confirmations.awaiting.length ? `${n(confirmations.awaiting.length, 'planter')} not confirmed` : undefined}
          onPress={() => router.push(`${base}/share`)}
        /> : null}
        {latest ? <Tile icon="stats-chart" title="Tallies" onPress={() => router.push(`${base}/tallies`)} /> : null}
      </View>

      <List>
        {/* Once there is a published plan, pins sit in today's card above. */}
        {progress ? null : <ListRow icon="flag" title={pins.open.length ? `Crew pins (${pins.open.length} open)` : 'Crew pins'} onPress={showPins} />}
        <ListRow icon="radio" title="Crew radio" onPress={() => router.push(`/mesh?blockId=${blockId}`)} />
        {latest ? <ListRow icon="layers" title="Map layers" onPress={() => router.push(`${base}/layers`)} /> : null}
        {latest ? <ListRow icon="time" title="History" onPress={() => router.push(`${base}/history`)} /> : null}
        <ListRow icon="create" title="Block details" onPress={showDetails} />
      </List>
    </Screen>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function Tile({ icon, title, detail, large, disabled, onPress }: { icon: IconName; title: string; detail?: string; large?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, large && styles.tileLarge, disabled && styles.off, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={large ? 26 : 22} color={colors.primaryInk} />
      <Text style={styles.tileTitle}>{title}</Text>
      {detail ? <Text style={styles.tileDetail} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { maxWidth: 700, width: '100%', alignSelf: 'center', gap: spacing.md },
  sos: { minHeight: touch.min, marginLeft: spacing.sm, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  sosText: { ...typo.label, color: colors.danger },
  overview: { gap: spacing.xs },
  label: { ...typo.caption, color: colors.textMuted, letterSpacing: 1.2 },
  confirm: { minHeight: touch.min, justifyContent: 'center', gap: spacing.sm },
  confirmRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  confirmText: { ...typo.label, flexShrink: 1, color: colors.text },
  track: { backgroundColor: colors.borderLight, height: 7, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 7, backgroundColor: colors.ok },

  back: { width: touch.min, height: touch.min, justifyContent: 'center' },
  big: { ...typo.display, color: colors.text },
  meta: { ...typo.subhead, color: colors.textMuted },
  stale: { color: colors.warning, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  tileLarge: { minHeight: 106 },
  tileTitle: { ...typo.label, color: colors.text },
  tileDetail: { ...typo.subhead, color: colors.textMuted },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
}));
