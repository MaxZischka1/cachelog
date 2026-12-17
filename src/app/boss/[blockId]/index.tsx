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
import { MapPreview } from '../../../ui/MapPreview';
import { fmtDateTime, fmtDay, shiftDay } from '../../../ui/format';
import { useConfirmations } from '../../../ui/hooks/useConfirmations';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { usePlanDraft } from '../../../ui/hooks/usePlanDraft';
import { usePins } from '../../../ui/pins';
import { TodayCard } from '../../../ui/plan/TodayCard';
import { Screen } from '../../../ui/Screen';
import { EmptyState, Section } from '../../../ui/Section';
import { EmergencyButton } from '../../../ui/EmergencyButton';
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
  const action = blockHomeAction({ publishedDay: latest?.content.day, dirty, today: now });
  const confirmed = confirmations.roster.length - confirmations.awaiting.length;
  // One main button that follows the day; everything else is a smaller tile or under More.
  const next = {
    publish: { title: `Send ${n(changes.length, 'change')}`, subtitle: draft ? `Plan for ${fmtDay(draft.content.day)}` : '', go: () => router.push(`${base}/review`) },
    'plan-first': { title: 'Plan the first day', subtitle: 'Draw pieces, drop caches, add your crew', go: () => router.push(`${base}/plan`) },
    'plan-today': { title: 'Plan today', subtitle: latest ? `Starts from the ${fmtDay(latest.content.day)} plan` : '', go: () => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, day: now } }) },
    tallies: { title: 'Enter tallies', subtitle: progress?.bagged.trees ? `${progress.bagged.trees.toLocaleString()} trees bagged so far` : 'Count what each planter put in', go: () => router.push(`${base}/tallies`) },
    edit: { title: 'Edit plan', subtitle: latest ? `For ${fmtDay(latest.content.day)}` : '', go: () => router.push(`${base}/plan`) },
  }[action];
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
        headerRight: () => <EmergencyButton blockId={blockId} />,
      }} />

      <View style={styles.overview}>
        <Text style={[styles.label, stale && styles.stale]}>
          {latest ? stale ? 'Last plan' : latest.content.day === now ? "Today's plan" : 'Next plan' : 'No plan yet'}
        </Text>
        <Text style={styles.big}>{latest ? fmtDay(latest.content.day) : block.name}</Text>
        {latest ? (
          <>
            <Text style={styles.meta}>Version {latest.version}, sent {fmtDateTime(latest.publishedAt)}{latest.message ? ` · “${latest.message}”` : ''}</Text>
            {confirmations.roster.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityHint="Open plan sharing and confirmations"
                style={({ pressed }) => [styles.confirm, pressed && styles.pressed]} onPress={() => router.push(`${base}/share`)}>
                <View style={styles.confirmRow}>
                  <Text style={styles.confirmText}>{confirmations.loaded ? `${confirmed} of ${confirmations.roster.length} planters have opened it` : 'Checking who has it…'}</Text>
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

      {/* Which block this is, at a glance, before the jobs. */}
      {latest || draft || block.layers.length ? (
        <MapPreview block={block} plan={draft?.content ?? latest?.content ?? null} pins={pins.mapPins}
          openLabel={latest || draft ? 'Open plan map' : 'Open map'} onOpen={() => router.push(`${base}/plan`)} />
      ) : null}

      <Button size="big" title={next.title} subtitle={next.subtitle} onPress={next.go} />
      {latest && <SyncStatus blockId={blockId} />}
      {draftingAnotherDay ? <Button variant="secondary" title={`Change the plan already sent (version ${latest.version})`} onPress={() => router.push(`${base}/quick`)} /> : null}

      {progress ? <TodayCard day={now} progress={progress} online={online} lastSync={sync.last} onPins={showPins} onPieces={() => router.push(`${base}/tallies`)} /> : null}

      {/* The other daytime jobs, smaller than the main button. */}
      {latest ? (
        <View style={styles.tiles}>
          {action === 'tallies' || action === 'publish' ? <Tile icon="map" title="Edit plan" onPress={() => router.push(`${base}/plan`)} /> : null}
          <Tile icon="cube-outline" title="Log drop" detail="Trees delivered" onPress={() => router.push(`${base}/drops`)} />
          {canPlanTomorrow({ publishedDay: latest.content.day, dirty, today: now }) ? (
            <Tile icon="calendar" title="Plan tomorrow" onPress={() => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, day: shiftDay(now, 1) } })} />
          ) : null}
        </View>
      ) : null}

      <Section title="More">
        <List>
          {/* Once there is a published plan, pins sit in today's card above. */}
          {progress ? null : <ListRow icon="flag" title={pins.open.length ? `Crew pins (${pins.open.length} open)` : 'Crew pins'} onPress={showPins} />}
          {latest ? <ListRow icon="stats-chart" title="Tallies" onPress={() => router.push(`${base}/tallies`)} /> : null}
          <ListRow icon="download" title="Open crew files" onPress={flow.busy ? () => undefined : flow.pickMany} />
          <ListRow icon="radio" title="Crew radio" onPress={() => router.push(`/mesh?blockId=${blockId}`)} />
          <ListRow icon="layers" title="Map layers" onPress={() => router.push(`${base}/layers`)} />
          {latest ? <ListRow icon="time" title="History" onPress={() => router.push(`${base}/history`)} /> : null}
          <ListRow icon="create" title="Block details" onPress={showDetails} />
        </List>
      </Section>
    </Screen>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function Tile({ icon, title, detail, onPress }: { icon: IconName; title: string; detail?: string; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.primaryInk} />
      <Text style={styles.tileTitle}>{title}</Text>
      {detail ? <Text style={styles.tileDetail} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  content: { maxWidth: 700, width: '100%', alignSelf: 'center', gap: spacing.md },
  overview: { gap: spacing.xs },
  label: { ...typo.subhead, color: colors.textMuted },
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
  tile: { flexGrow: 1, flexBasis: '30%', minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  tileTitle: { ...typo.label, color: colors.text },
  tileDetail: { ...typo.subhead, color: colors.textMuted },
  pressed: { opacity: 0.7 },
}));
