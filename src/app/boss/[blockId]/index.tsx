import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { today } from '../../../core/plan';
import { dayProgress } from '../../../core/tally';
import { blockHomeAction, canPlanTomorrow } from '../../../ui/blockHome';
import { Button } from '../../../ui/Button';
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
import { font, radii, spacing, touch } from '../../../ui/theme';

/** Crew boss block home: where the plan and the day stand, then places to go. A big button only while editing. */
export default function BlockHome() {
  const styles = useStyles();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const { block, latest, draft, changes, dirty, loading } = usePlanDraft(blockId);
  const confirmations = useConfirmations(blockId, latest);
  const pins = usePins(blockId);
  const flow = useImportFlow();
  const { data: versions } = useVersions(blockId);
  const { settings } = useSettings();
  const base = `/boss/${blockId}`;
  const now = today();
  const progress = useMemo(
    () => (versions && !pins.loading ? dayProgress(versions, pins.log, blockId, now, settings?.deviceId) : null),
    [versions, pins.loading, pins.log, blockId, now, settings?.deviceId],
  );

  if (loading) return <Screen>{null}</Screen>;
  if (!block) return <Screen><EmptyState title="Block not found" /></Screen>;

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
    <Screen footer={<Button title="Emergency" variant="danger" onPress={() => router.push(`/emergency?blockId=${blockId}`)} />}>
      <Stack.Screen options={{ title: block.name, headerRight: () => <Button title="Block details" variant="ghost" size="small" style={styles.headerButton} onPress={showDetails} /> }} />

      <View>
        <Text style={styles.big}>{latest ? `v${latest.version} · ${fmtDay(latest.content.day)}` : 'Nothing published yet'}</Text>
        {latest ? (
          <Text style={[styles.meta, stale && styles.stale]}>
            {stale ? 'Old plan. ' : ''}
            {confirmations.roster.length ? `${confirmed} of ${confirmations.roster.length} planters confirmed` : 'No planters on this plan'}
          </Text>
        ) : null}
        {latest ? <Text style={styles.meta}>Published {fmtDateTime(latest.publishedAt)}{latest.message ? ` · “${latest.message}”` : ''}</Text> : null}
      </View>

      {next ? <Button size="big" title={next.title} subtitle={next.subtitle} onPress={() => router.push(`${base}/${next.to}`)} /> : null}
      {draftingAnotherDay ? <Button variant="secondary" title={`Change the published plan (v${latest.version})`} onPress={() => router.push(`${base}/quick`)} /> : null}

      {/* The daytime jobs, biggest and first. */}
      <View style={styles.tiles}>
        <Tile large icon="cube" title="Log drop" detail={latest ? 'Trees delivered to a cache' : 'Publish first'} disabled={!latest} onPress={() => router.push(`${base}/drops`)} />
        <Tile large icon="download" title="Open crew files" detail="Pick them all at once" disabled={flow.busy} onPress={flow.pickMany} />
      </View>

      {progress ? <TodayCard day={now} progress={progress} onPins={showPins} onPieces={() => router.push(`${base}/tallies`)} /> : null}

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
        <Tile
          icon="share"
          title="Send plan"
          disabled={!latest}
          detail={!latest ? 'Publish first' : confirmations.awaiting.length ? `${n(confirmations.awaiting.length, 'planter')} not confirmed` : undefined}
          onPress={() => router.push(`${base}/share`)}
        />
        <Tile icon="stats-chart" title="Tallies" detail={latest ? undefined : 'Publish first'} disabled={!latest} onPress={() => router.push(`${base}/tallies`)} />
      </View>

      <View style={styles.list}>
        {/* Once there is a published plan, pins sit in today's card above. */}
        {progress ? null : <ListRow icon="flag" title={pins.open.length ? `Crew pins (${pins.open.length} open)` : 'Crew pins'} onPress={showPins} />}
        <ListRow icon="radio" title="Crew radio" onPress={() => router.push(`/mesh?blockId=${blockId}`)} />
        <ListRow icon="layers" title="Map layers" onPress={() => router.push(`${base}/layers`)} />
        <ListRow icon="time" title="History" disabled={!latest} onPress={() => router.push(`${base}/history`)} />
        <ListRow icon="create" title="Block details" onPress={showDetails} />
      </View>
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
      <Ionicons name={icon} size={large ? 34 : 24} color={colors.primaryInk} />
      <Text style={styles.tileTitle}>{title}</Text>
      {detail ? <Text style={styles.tileDetail} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

function ListRow({ icon, title, disabled, onPress }: { icon: IconName; title: string; disabled?: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, disabled && styles.off, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.primaryInk} />
      <Text style={styles.rowTitle}>{title}</Text>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  headerButton: { minHeight: touch.min },
  big: { fontSize: font.title, fontWeight: '800', color: colors.text },
  meta: { fontSize: font.body, color: colors.textMuted, marginTop: spacing.xs },
  stale: { color: colors.warning, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1.5, borderColor: colors.border, padding: spacing.md, gap: spacing.xs },
  tileLarge: { minHeight: touch.big * 2, padding: spacing.lg },
  tileTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  tileDetail: { fontSize: font.small, color: colors.textMuted },
  list: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.min },
  rowTitle: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
}));
