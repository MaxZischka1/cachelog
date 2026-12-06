import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { today } from '../../../core/plan';
import { blockHomeAction, canPlanTomorrow } from '../../../ui/blockHome';
import { Button } from '../../../ui/Button';
import { fmtDateTime, fmtDay, shiftDay } from '../../../ui/format';
import { useConfirmations } from '../../../ui/hooks/useConfirmations';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { usePlanDraft } from '../../../ui/hooks/usePlanDraft';
import { pinText, usePins } from '../../../ui/pins';
import { Screen } from '../../../ui/Screen';
import { EmptyState } from '../../../ui/Section';
import { makeStyles, useColors } from '../../../ui/appearance';
import { font, radii, spacing, touch } from '../../../ui/theme';

/** Crew boss block home: where the plan stands and places to go. A big button only while editing. */
export default function BlockHome() {
  const styles = useStyles();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const { block, latest, draft, changes, dirty, loading } = usePlanDraft(blockId);
  const confirmations = useConfirmations(blockId, latest);
  const pins = usePins(blockId);
  const flow = useImportFlow();
  const base = `/boss/${blockId}`;

  if (loading) return <Screen>{null}</Screen>;
  if (!block) return <Screen><EmptyState title="Block not found" /></Screen>;

  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const now = today();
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

  return (
    <Screen footer={<Button title="Emergency" variant="danger" onPress={() => router.push(`/emergency?blockId=${blockId}`)} />}>
      <Stack.Screen options={{ title: block.name, headerRight: () => <Button title="Edit" variant="ghost" size="small" accessibilityLabel="Edit block details" onPress={() => router.push(`/boss/block-form?blockId=${blockId}`)} /> }} />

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
        <Tile icon="flag" title="Crew pins" detail={pins.open.length ? `${pins.open.length} open: ${pinText(pins.open[0].pin)}` : 'Nothing flagged'} alert={pins.open.length > 0} onPress={() => router.push(`/pins?blockId=${blockId}`)} />
        <Tile icon="stats-chart" title="Tallies" disabled={!latest} onPress={() => router.push(`${base}/tallies`)} />
        <Tile icon="download" title="Open updates" detail="Pick all at once" onPress={flow.pickMany} />
      </View>

      <View style={styles.setup}>
        <Button style={styles.flex} size="small" variant="ghost" title="Crew radio" onPress={() => router.push(`/mesh?blockId=${blockId}`)} />
        <Button style={styles.flex} size="small" variant="ghost" title="Map layers" onPress={() => router.push(`${base}/layers`)} />
        <Button style={styles.flex} size="small" variant="ghost" title="History" disabled={!latest} onPress={() => router.push(`${base}/history`)} />
      </View>
    </Screen>
  );
}

function Tile({ icon, title, detail, alert, disabled, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; detail?: string; alert?: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, disabled && styles.off, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={26} color={alert ? colors.warning : colors.primaryInk} />
      <Text style={styles.tileTitle}>{title}</Text>
      {detail ? <Text style={[styles.tileDetail, alert && styles.stale]} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  big: { fontSize: font.title, fontWeight: '800', color: colors.text },
  meta: { fontSize: font.body, color: colors.textMuted, marginTop: spacing.xs },
  stale: { color: colors.warning, fontWeight: '700' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: touch.big * 1.6, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1.5, borderColor: colors.border, padding: spacing.lg, gap: spacing.xs },
  tileTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  tileDetail: { fontSize: font.small, color: colors.textMuted },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  setup: { flexDirection: 'row' },
}));
