import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { today } from '../../../core/plan';
import { readersFor } from '../../../core/tally/receipts';
import { formatCents, formatCount } from '../../../core/tally';
import type { ID, LogEntry } from '../../../core/types';
import { chooseSheet, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { usePlanterRadio } from '../../../ui/crewRadio';
import { fmtDay, fmtTime, speciesFromBlock } from '../../../ui/format';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { useLogWriter } from '../../../ui/hooks/useLogWriter';
import { useMyDay } from '../../../ui/hooks/useMyDay';
import { usePlanterData } from '../../../ui/hooks/usePlanter';
import { useSendUpdates } from '../../../ui/hooks/useSendUpdates';
import { NumberField } from '../../../ui/NumberField';
import { usePins } from '../../../ui/pins';
import { matchPlanter } from '../../../ui/planterMatch';
import { QuickPinSheet } from '../../../ui/planter/QuickPin';
import { TopBar } from '../../../ui/planter/TopBar';
import { EmptyState } from '../../../ui/Section';
import { UndoToast, type Undoable } from '../../../ui/UndoToast';
import { Sheet, TextPromptSheet } from '../../../ui/Sheet';
import { colors, font, radii, spacing, tabular, touch } from '../../../ui/theme';

/** Bundle-of-trees amounts offered as one-tap buttons. */
const AMOUNTS = [100, 200, 300, 400];
const VOID_REASONS = ['Logged twice', 'Wrong amount', 'Wrong species or cache'];

/**
 * Today: the planter's numbers and the bag-up log. Picking a species then tapping an amount logs
 * straight away (two taps); "same as last" is one. Mistakes are undone, never confirmed up front.
 */
export default function Today() {
  const d = usePlanterData();
  const radio = usePlanterRadio();
  const day = today();
  const my = useMyDay(d.planter?.id);
  const { add, voidIt } = useLogWriter(d.blockId, day);
  const updates = useSendUpdates(d.blockId);
  const flow = useImportFlow();
  const pins = usePins(d.blockId);

  const speciesOptions = useMemo(() => {
    const fromCache = d.cache?.trees.map((t) => t.species) ?? [];
    const fromPiece = d.piece?.prescription?.species ?? [];
    const all = [...fromCache, ...fromPiece, ...speciesFromBlock(d.block, d.plan)];
    return [...new Set(all)];
  }, [d.cache, d.piece, d.block, d.plan]);

  const publication = JSON.stringify([d.blockId, d.planter?.id, d.latest?.version, d.latest?.publishedAt, d.radioAssignment?.digest]);
  const [selection, setSelection] = useState<{ publication: string; cacheId?: ID; species?: string }>();
  const current = selection?.publication === publication ? selection : undefined;
  const cacheId = current?.cacheId ?? d.cache?.id ?? d.plan?.caches[0]?.id;
  const [undo, setUndo] = useState<Undoable | null>(null);
  const [flagging, setFlagging] = useState(false);
  const [custom, setCustom] = useState(false);
  const [customCount, setCustomCount] = useState<number | undefined>();
  const [voidTarget, setVoidTarget] = useState<LogEntry | null>(null);

  const last = my.data?.last ?? null;
  const recentSpecies = last?.trees[0]?.species;
  const species = current?.species ?? (recentSpecies && speciesOptions.includes(recentSpecies) ? recentSpecies : speciesOptions[0]);
  // The name typed at setup usually is the roster name: don't ask twice.
  const match = !d.planter && d.plan && d.settings ? matchPlanter(d.settings.userName, d.plan.planters) : undefined;
  const matchId = match?.id;
  useEffect(() => {
    if (matchId) d.update({ planterId: matchId }).catch((e) => showError('Could not save your name', e));
  }, [matchId, d.update]);

  if (d.loading) return <View style={styles.screen} />;

  if (!d.block || !d.plan) {
    return (
      <View style={styles.screen}>
        <TopBar title="Today" />
        <EmptyState title="No plan on this phone yet" message="Ask your crew boss to AirDrop today's plan, then import it here.">
          <Button title="Import plan file" size="big" busy={flow.busy} onPress={flow.pick} style={styles.wide} />
        </EmptyState>
      </View>
    );
  }

  if (!d.planter) {
    return (
      <View style={styles.screen}>
        <TopBar title="Which one is you?" subtitle={d.block.name} blockId={d.blockId} />
        <ScrollView contentContainerStyle={styles.content}>
          {d.plan.planters.map((p) => (
            <Button key={p.id} title={p.name} size="big" variant="secondary" onPress={() => d.update({ planterId: p.id }).catch((e) => showError('Could not save', e))} />
          ))}
          {d.plan.planters.length === 0 ? <EmptyState title="No names on this plan" message="Ask your crew boss to add you, then import the new plan." /> : null}
          <Button title="Import a newer plan" variant="ghost" busy={flow.busy} onPress={flow.pick} />
        </ScrollView>
      </View>
    );
  }

  const planterId = d.planter.id;
  const cache = d.plan.caches.find((c) => c.id === cacheId) ?? null;

  const log = async (count: number, sp: string | undefined = species) => {
    if (!sp) return showError('Pick a species', 'Tap the species you bagged up.');
    if (!cacheId) return showError('No cache in this plan', 'Ask the crew boss to add a cache.');
    try {
      const e = await add('bagup', { planterId, cacheId, trees: [{ species: sp, count }] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setUndo({
        id: e.id,
        text: `Logged +${formatCount(count)} ${sp}`,
        undo: () => void voidIt(e, 'Undone right after logging').catch((err) => showError('Could not undo', err)),
      });
    } catch (err) {
      showError('Could not log the bag-up', err);
    }
  };

  const voidBagUp = async (target: LogEntry) => {
    const picked = await chooseSheet('Void this bag-up?', 'It stays in your log, struck out, but no longer counts.', [
      ...VOID_REASONS.map((reason) => ({ label: reason, value: reason, destructive: true })),
      { label: 'Other reason…', value: 'other' },
    ]);
    if (picked === 'other') setVoidTarget(target);
    else if (picked) voidIt(target, picked).catch((err) => showError('Could not void the bag-up', err));
  };

  const pickCache = async () => {
    const id = await chooseSheet(
      'Bagging up from',
      undefined,
      d.plan!.caches.map((c) => ({ label: c.id === d.cache?.id ? `${c.name} (yours)` : c.name, value: c.id })),
    );
    if (id) setSelection({ ...current, publication, cacheId: id });
  };

  const day$ = my.data ? formatCents(my.data.cents) : '$0.00';
  const trees = my.data?.trees ?? 0;
  const vs = my.data?.yesterday != null ? trees - my.data.yesterday : null;
  const lastTrees = last?.blockId === d.blockId && last?.trees[0] && speciesOptions.includes(last.trees[0].species) ? last.trees[0] : undefined;
  const subtitle = [d.planter.name, fmtDay(day), d.block.name].join(' · ');
  // A plan published the evening before is upcoming, not old.
  const stale = d.plan.day < day;
  const upcoming = d.plan.day > day;
  const unread = !stale && !!d.latest && !pins.loading && !readersFor(d.latest, pins.log).has(planterId);
  const summary = [
    `${day$} earned`,
    `${my.data?.bagups.length ?? 0} bag-up${my.data?.bagups.length === 1 ? '' : 's'}`,
    vs == null ? null : `${vs >= 0 ? '+' : '−'}${formatCount(Math.abs(vs))} vs yesterday`,
  ].filter(Boolean).join(' · ');
  const oneSpecies = speciesOptions.length <= 1;

  return (
    <View style={styles.screen}>
      <TopBar title="Today" subtitle={subtitle} blockId={d.blockId} />
      <ScrollView contentContainerStyle={styles.content}>
        {radio?.canReviewIncoming ? (
          <Button
            title="Review new assignment"
            subtitle={[radio.incomingPiece?.name, radio.incomingCache?.name].filter(Boolean).join(' · ')}
            size="big"
            onPress={() => router.push({ pathname: '/mesh', params: { blockId: d.blockId } })}
          />
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityHint={d.cache ? 'Shows your cache on the map' : 'Opens the plan'}
          onPress={() => {
            if (d.cache) router.navigate({ pathname: '/planter/map', params: { showCache: String(Date.now()) } });
            else router.navigate('/planter/plan');
          }}
          style={({ pressed }) => [styles.assignment, stale && styles.assignmentStale, pressed && styles.pressed]}
        >
          <View style={styles.flex}>
            <Text style={styles.assignmentTitle}>{[d.piece?.name, d.cache?.name].filter(Boolean).join(' · ') || 'No assignment yet'}</Text>
            <Text style={[styles.assignmentMeta, stale && styles.staleText]}>
              {stale ? `Old plan, for ${fmtDay(d.plan.day)}` : upcoming ? `Next shift, ${fmtDay(d.plan.day)}` : 'Your assignment'} · {d.radioAssignment ? `radio v${d.radioAssignment.version}` : `v${d.latest?.version}`}
            </Text>
            {unread && !d.radioAssignment && d.latest?.message ? <Text style={styles.assignmentMeta} numberOfLines={2}>“{d.latest.message}”</Text> : null}
          </View>
          <Ionicons name={d.cache ? 'map' : 'chevron-forward'} size={24} color={colors.primary} />
        </Pressable>
        {unread ? <Button title={`Read and confirm plan v${d.latest?.version}`} variant="secondary" onPress={() => router.navigate('/planter/plan')} /> : null}

        <View>
          <View style={styles.hero}>
            <Text style={styles.heroNumber} accessibilityLabel={`${trees} trees today`}>
              {formatCount(trees)}
            </Text>
            <Text style={styles.heroLabel}>trees today</Text>
          </View>
          <Text style={styles.summary}>{summary}</Text>
        </View>

        {lastTrees ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Log ${lastTrees.count} ${lastTrees.species} again`}
            onPress={() => log(lastTrees.count, lastTrees.species)}
            style={({ pressed }) => [styles.repeat, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={styles.repeatLabel}>Same as last</Text>
              <Text style={styles.repeatValue}>
                +{formatCount(lastTrees.count)} {lastTrees.species}
              </Text>
            </View>
            <View style={styles.repeatGo}>
              <Ionicons name="add" size={34} color={colors.primary} />
            </View>
          </Pressable>
        ) : null}

        <View style={styles.panel}>
          <View style={styles.panelHead}>
            <Text style={styles.panelTitle}>{oneSpecies && species ? `Bag up ${species}` : 'Bag up'}</Text>
            <Pressable accessibilityRole="button" onPress={pickCache} hitSlop={10} style={styles.cacheLink}>
              <Ionicons name="cube-outline" size={16} color={colors.textMuted} />
              <Text style={styles.cacheText} numberOfLines={1}>{cache ? cache.name : 'Pick cache'}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
          {oneSpecies ? null : (
            <View style={styles.chips}>
              {speciesOptions.map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityState={{ selected: s === species }}
                  onPress={() => setSelection({ ...current, publication, species: s })}
                  style={[styles.chip, s === species && styles.chipOn]}
                >
                  <Text style={[styles.chipText, s === species && styles.chipTextOn]}>{s}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.amounts}>
            {AMOUNTS.map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Log ${n} ${species ?? ''}`}
                onPress={() => log(n)}
                style={({ pressed }) => [styles.amount, pressed && styles.amountPressed]}
              >
                <Text style={styles.amountText}>+{n}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.secondRow}>
          <Button style={styles.flex} title="Other amount" variant="secondary" onPress={() => { setCustomCount(undefined); setCustom(true); }} />
          <Button style={styles.flex} title="Flag this spot" variant="secondary" onPress={() => setFlagging(true)} />
        </View>

        <View style={styles.logHead}>
          <Text style={styles.sectionTitle}>Bag-ups</Text>
          <Pressable onPress={() => router.push('/planter/totals')} hitSlop={10} style={styles.cacheLink}>
            <Text style={styles.link}>Season</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.primary} />
          </Pressable>
        </View>
        <View style={styles.log}>
          {my.data && my.data.bagups.length === 0 && my.data.voided.length === 0 ? (
            <Text style={styles.muted}>Nothing yet today. Your first bag-up shows here.</Text>
          ) : null}
          {[...(my.data?.bagups ?? []).map((e) => ({ e, voided: false })), ...(my.data?.voided ?? []).map((v) => ({ e: v.entry, voided: true }))]
            .sort((a, b) => b.e.createdAt.localeCompare(a.e.createdAt))
            .map(({ e, voided }) => (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityHint={voided ? undefined : 'Void this bag-up'}
                disabled={voided}
                onPress={() => void voidBagUp(e)}
                style={styles.row}
              >
                <Text style={styles.rowTime}>{fmtTime(e.createdAt)}</Text>
                <Text style={[styles.rowText, voided && styles.rowVoid]} numberOfLines={1}>
                  +{e.trees.map((t) => `${formatCount(t.count)} ${t.species}`).join(', ')}
                </Text>
                {voided ? <Text style={styles.voidTag}>VOID</Text> : <Text style={styles.rowCache}>{d.plan!.caches.find((c) => c.id === e.cacheId)?.name ?? ''}</Text>}
              </Pressable>
            ))}
        </View>

        <Button title="Send my day to the crew boss" variant="secondary" busy={updates.sending} onPress={updates.send} />
      </ScrollView>

      <UndoToast item={undo} onDone={() => setUndo(null)} />
      <QuickPinSheet visible={flagging} blockId={d.blockId} onClose={() => setFlagging(false)} onSaved={setUndo} />

      <Sheet
        visible={custom}
        title={`Other amount${species ? ` · ${species}` : ''}`}
        onClose={() => setCustom(false)}
        actions={
          <Button
            title={customCount ? `Log +${formatCount(customCount)}` : 'Log'}
            size="big"
            disabled={!customCount}
            onPress={() => {
              setCustom(false);
              if (customCount) log(customCount);
            }}
          />
        }
      >
        <NumberField value={customCount} onChange={setCustomCount} placeholder="Trees" suffix="trees" big autoFocus />
      </Sheet>

      <TextPromptSheet
        visible={!!voidTarget}
        title="Void this bag-up?"
        message="Say why:"
        placeholder="e.g. logged twice"
        confirmLabel="Void bag-up"
        destructive
        onCancel={() => setVoidTarget(null)}
        onSubmit={(reason) => {
          const t = voidTarget;
          setVoidTarget(null);
          if (t) voidIt(t, reason).catch((err) => showError('Could not void the bag-up', err));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 120, gap: spacing.md },
  flex: { flex: 1 },
  wide: { alignSelf: 'stretch' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },

  hero: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.sm },
  heroNumber: { fontSize: font.hero, fontWeight: '800', color: colors.text, letterSpacing: -2, ...tabular },
  heroLabel: { fontSize: font.large, fontWeight: '600', color: colors.textMuted },

  summary: { fontSize: font.body, fontWeight: '600', color: colors.textMuted, ...tabular },
  assignment: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  assignmentStale: { backgroundColor: colors.warningBg },
  assignmentTitle: { fontSize: font.large, fontWeight: '800', color: colors.text },
  assignmentMeta: { fontSize: font.small, color: colors.textMuted },
  staleText: { color: colors.warning, fontWeight: '700' },
  secondRow: { flexDirection: 'row', gap: spacing.sm },

  repeat: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 80,
    borderRadius: radii.card,
    backgroundColor: colors.primary,
    paddingLeft: spacing.xl,
    paddingRight: spacing.md,
  },
  repeatLabel: { fontSize: font.small, fontWeight: '700', color: colors.primaryText, opacity: 0.75 },
  repeatValue: { fontSize: font.title, fontWeight: '800', color: colors.primaryText, letterSpacing: -0.5, ...tabular },
  repeatGo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primaryText, alignItems: 'center', justifyContent: 'center' },

  panel: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  panelTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  cacheLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, flexShrink: 1 },
  cacheText: { fontSize: font.small, color: colors.textMuted, fontWeight: '600', flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 48, paddingHorizontal: spacing.lg, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.text },
  chipText: { fontSize: font.body, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.bg },
  amounts: { flexDirection: 'row', gap: spacing.sm },
  amount: { flex: 1, height: touch.big, borderRadius: radii.control, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  amountPressed: { backgroundColor: colors.primaryMuted },
  amountText: { fontSize: font.large + 2, fontWeight: '800', color: colors.text, ...tabular },

  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  sectionTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  link: { fontSize: font.body, fontWeight: '600', color: colors.primary },
  log: { backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, marginTop: -spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowTime: { width: 72, fontSize: font.small, color: colors.textMuted, ...tabular },
  rowText: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text, ...tabular },
  rowVoid: { textDecorationLine: 'line-through', color: colors.textFaint },
  rowCache: { fontSize: font.small, color: colors.textMuted },
  voidTag: { fontSize: 12, fontWeight: '800', color: colors.danger, letterSpacing: 1 },
  muted: { fontSize: font.small, color: colors.textMuted, paddingVertical: spacing.md },
});
