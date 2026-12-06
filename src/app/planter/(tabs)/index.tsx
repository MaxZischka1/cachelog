import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { today } from '../../../core/plan';
import { readersFor } from '../../../core/tally/receipts';
import { formatCount } from '../../../core/tally';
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
import { createBagGuard } from '../../../ui/planter/bagGuard';
import { usePins } from '../../../ui/pins';
import { matchPlanter } from '../../../ui/planterMatch';
import { QuickPinSheet } from '../../../ui/planter/QuickPin';
import { hazardLines } from '../../../ui/safety';
import { TopBar } from '../../../ui/planter/TopBar';
import { EmptyState } from '../../../ui/Section';
import { UndoToast, type Undoable } from '../../../ui/UndoToast';
import { Sheet, TextPromptSheet } from '../../../ui/Sheet';
import { makeStyles, useColors } from '../../../ui/appearance';
import { font, radii, spacing, tabular, touch } from '../../../ui/theme';

/** Bundle-of-trees amounts offered as one-tap buttons. */
const AMOUNTS = [100, 200, 300, 400];
const VOID_REASONS = ['Logged twice', 'Wrong amount', 'Wrong species or cache'];

/**
 * Today: the planter's numbers and the bag-up log. The logging pad is fixed above the tab bar, so
 * a button is always in the same place whatever appears above it. Picking a species then tapping an
 * amount logs straight away; "same as last" is one tap. Mistakes are undone, never confirmed.
 */
export default function Today() {
  const colors = useColors();
  const styles = useStyles();
  const d = usePlanterData();
  const radio = usePlanterRadio();
  const day = today();
  const my = useMyDay(d.planter?.id);
  const { add, voidIt } = useLogWriter(d.blockId, day);
  const updates = useSendUpdates(d.blockId);
  const flow = useImportFlow();
  const pins = usePins(d.blockId);
  // Short phones get a tighter pad so today's count stays in view.
  const compact = useWindowDimensions().height < 740;
  const [guard] = useState(() => createBagGuard());
  const [held, setHeld] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), 2500);
    return () => clearTimeout(timer);
  }, [held]);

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
    const started = guard.begin(`${cacheId}:${sp}:${count}`, Date.now());
    if (started === 'busy') return;
    if (started === 'repeat') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setHeld({ id: String(Date.now()), text: `+${formatCount(count)} ${sp} was just logged once` });
      return;
    }
    let saved = false;
    try {
      const e = await add('bagup', { planterId, cacheId, trees: [{ species: sp, count }] });
      saved = true;
      setHeld(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setUndo({
        id: e.id,
        text: `Logged +${formatCount(count)} ${sp}`,
        undo: () => void voidIt(e, 'Undone right after logging').then(() => guard.reset()).catch((err) => showError('Could not undo', err)),
      });
    } catch (err) {
      showError('Could not log the bag-up', err);
    } finally {
      guard.end(saved, Date.now());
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

  // Whole dollars: it is an estimate until the boss tallies.
  const dollars = formatCount(Math.round((my.data?.cents ?? 0) / 100));
  const trees = my.data?.trees ?? 0;
  const vs = my.data?.yesterday != null ? trees - my.data.yesterday : null;
  const lastTrees = last?.blockId === d.blockId && last?.trees[0] && speciesOptions.includes(last.trees[0].species) ? last.trees[0] : undefined;
  const subtitle = [d.planter.name, fmtDay(day), d.block.name].join(' · ');
  // A plan published the evening before is upcoming, not old.
  const stale = d.plan.day < day;
  const upcoming = d.plan.day > day;
  const unread = !stale && !!d.latest && !pins.loading && !readersFor(d.latest, pins.log).has(planterId);
  const summary = [
    `about $${dollars}`,
    `${my.data?.bagups.length ?? 0} bag-up${my.data?.bagups.length === 1 ? '' : 's'}`,
    vs == null ? null : `${vs >= 0 ? '+' : '−'}${formatCount(Math.abs(vs))} vs yesterday`,
  ].filter(Boolean).join(' · ');

  const keyHeight = { height: compact ? 56 : 76 };
  const hazards = hazardLines(d.plan.hazards, pins.open);
  const hazardText = hazards.length ? `${hazards[0]}${hazards.length > 1 ? `  +${hazards.length - 1} more` : ''}` : null;
  // A short phone has no room for a separate confirm button, so the assignment card carries it.
  const cardConfirms = compact && unread && !d.radioAssignment;

  return (
    <View style={styles.screen}>
      <TopBar title="Today" subtitle={subtitle} blockId={d.blockId} />
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.content, compact && styles.contentCompact]}>
          <View>
            <View style={styles.hero}>
              <Text style={[styles.heroNumber, compact && styles.heroNumberCompact]} accessibilityLabel={`${trees} trees today`}>
                {formatCount(trees)}
              </Text>
              <Text style={styles.heroLabel}>trees today</Text>
            </View>
            <Text style={styles.summary}>{summary}</Text>
          </View>

          {radio?.canReviewIncoming ? (
            <Button
              title="Review new assignment"
              subtitle={[radio.incomingPiece?.name, radio.incomingCache?.name].filter(Boolean).join(' · ')}
              size="big"
              onPress={() => router.push({ pathname: '/mesh', params: { blockId: d.blockId } })}
            />
          ) : null}

          {hazardText && !compact ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Hazards: ${hazards.join('. ')}`} accessibilityHint="Opens the plan" onPress={() => router.navigate('/planter/plan')} style={({ pressed }) => [styles.hazard, pressed && styles.pressed]}>
              <Ionicons name="warning" size={22} color={colors.danger} />
              <Text style={styles.hazardText} numberOfLines={2}>{hazardText}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityHint={d.cache && !cardConfirms ? 'Shows your cache on the map' : 'Opens the plan'}
            onPress={() => {
              if (d.cache && !cardConfirms) router.navigate({ pathname: '/planter/map', params: { showCache: String(Date.now()) } });
              else router.navigate('/planter/plan');
            }}
            style={({ pressed }) => [styles.assignment, compact && styles.assignmentCompact, stale && styles.assignmentStale, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={styles.assignmentTitle}>{[d.piece?.name, d.cache?.name].filter(Boolean).join(' · ') || 'No assignment yet'}</Text>
              <Text style={[styles.assignmentMeta, stale && styles.staleText]}>
                {stale ? `Old plan, for ${fmtDay(d.plan.day)}` : upcoming ? `Next shift, ${fmtDay(d.plan.day)}` : 'Your assignment'} · {d.radioAssignment ? `radio v${d.radioAssignment.version}` : `v${d.latest?.version}`}
                {cardConfirms ? ' · tap to confirm' : ''}
              </Text>
              {hazardText && compact ? (
                <View style={styles.hazardInline}>
                  <Ionicons name="warning" size={16} color={colors.danger} />
                  <Text style={styles.hazardInlineText} numberOfLines={1}>{hazardText}</Text>
                </View>
              ) : null}
              {!compact && unread && !d.radioAssignment && d.latest?.message ? <Text style={styles.assignmentMeta} numberOfLines={2}>“{d.latest.message}”</Text> : null}
            </View>
            <Ionicons name={d.cache && !cardConfirms ? 'map' : 'chevron-forward'} size={24} color={colors.primaryInk} />
          </Pressable>
          {unread && !cardConfirms ? <Button title={`Read and confirm plan v${d.latest?.version}`} variant="secondary" onPress={() => router.navigate('/planter/plan')} /> : null}

          <View style={styles.logHead}>
            <Text style={styles.sectionTitle}>Bag-ups</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/planter/totals')} style={styles.season}>
              <Text style={styles.link}>Season</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primaryInk} />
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
        {/* Drawn over the undo message, which keeps its own timer underneath. */}
        {held ? (
          <View style={styles.held} accessibilityLiveRegion="assertive">
            <Ionicons name="hand-left" size={20} color={colors.warning} />
            <Text style={styles.heldText}>{held.text}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.pad}>
        <View style={styles.chips}>
          {speciesOptions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityState={{ selected: s === species }}
              onPress={() => setSelection({ ...current, publication, species: s })}
              style={[styles.chip, !compact && styles.chipTall, s === species && styles.chipOn]}
            >
              <Text style={[styles.chipText, s === species && styles.chipTextOn]}>{s}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel={`Bagging up from ${cache?.name ?? 'no cache'}. Change cache`} onPress={pickCache} style={[styles.cacheLink, !compact && styles.chipTall]}>
            <Ionicons name="cube-outline" size={18} color={colors.textMuted} />
            <Text style={styles.cacheText} numberOfLines={1}>{cache ? cache.name : 'Pick cache'}</Text>
            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
        {[AMOUNTS.slice(0, 2), AMOUNTS.slice(2)].map((pair) => (
          <View key={pair[0]} style={styles.amounts}>
            {pair.map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Log ${n} ${species ?? ''}`}
                onPress={() => log(n)}
                style={({ pressed }) => [styles.amount, keyHeight, pressed && styles.amountPressed]}
              >
                <Text style={styles.amountText} maxFontSizeMultiplier={1.4}>+{n}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        {/* The slot is always here, so nothing below or above it moves after the first bag-up. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={lastTrees ? `Log ${lastTrees.count} ${lastTrees.species} again` : 'Same as last, available after your first bag-up'}
          accessibilityState={{ disabled: !lastTrees }}
          disabled={!lastTrees}
          onPress={() => lastTrees && log(lastTrees.count, lastTrees.species)}
          style={({ pressed }) => [styles.repeat, { height: compact ? 56 : 64 }, !lastTrees && styles.repeatEmpty, pressed && styles.pressed]}
        >
          <Text style={[styles.repeatValue, !lastTrees && styles.repeatValueEmpty]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {lastTrees ? `Same as last  +${formatCount(lastTrees.count)} ${lastTrees.species}` : 'Same as last'}
          </Text>
        </Pressable>
        <View style={styles.secondRow}>
          <Button style={styles.flex} title={compact ? 'Other' : 'Other amount'} variant="secondary" onPress={() => { setCustomCount(undefined); setCustom(true); }} />
          <Button style={styles.flex} title="Flag this spot" variant="secondary" onPress={() => setFlagging(true)} />
        </View>
      </View>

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

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 72, gap: spacing.md },
  contentCompact: { gap: spacing.sm },
  flex: { flex: 1 },
  wide: { alignSelf: 'stretch' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },

  hero: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  heroNumber: { fontSize: font.hero, fontWeight: '800', color: colors.text, letterSpacing: -2, ...tabular },
  heroNumberCompact: { fontSize: 44 },
  heroLabel: { fontSize: font.large, fontWeight: '600', color: colors.textMuted },

  summary: { fontSize: font.body, fontWeight: '600', color: colors.textMuted, ...tabular },
  hazard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, backgroundColor: colors.dangerBg, borderRadius: radii.control, borderWidth: 1, borderColor: colors.danger, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  hazardText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  hazardInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hazardInlineText: { flex: 1, fontSize: font.small, fontWeight: '700', color: colors.text },
  assignment: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  assignmentCompact: { minHeight: touch.min, paddingVertical: spacing.sm },
  assignmentStale: { backgroundColor: colors.warningBg },
  assignmentTitle: { fontSize: font.large, fontWeight: '800', color: colors.text },
  assignmentMeta: { fontSize: font.small, color: colors.textMuted },
  staleText: { color: colors.warning, fontWeight: '700' },

  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  secondRow: { flexDirection: 'row', gap: spacing.sm },
  repeat: { borderRadius: radii.control, backgroundColor: colors.primary, borderWidth: 1.5, borderColor: colors.primaryInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  repeatEmpty: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  repeatValue: { fontSize: font.large + 2, fontWeight: '800', color: colors.primaryText, ...tabular },
  repeatValueEmpty: { color: colors.textMuted, fontWeight: '600' },

  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: { minHeight: 48, minWidth: 56, paddingHorizontal: spacing.lg, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipTall: { minHeight: touch.min },
  chipOn: { backgroundColor: colors.text },
  chipText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.bg },
  cacheLink: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 48 },
  cacheText: { fontSize: font.body, color: colors.textMuted, fontWeight: '700', flexShrink: 1 },
  amounts: { flexDirection: 'row', gap: spacing.sm },
  amount: { flex: 1, borderRadius: radii.control, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  amountPressed: { backgroundColor: colors.primaryMuted },
  amountText: { fontSize: font.title, fontWeight: '800', color: colors.text, ...tabular },

  held: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.sm, minHeight: touch.min, borderRadius: radii.control, backgroundColor: colors.warningBg, borderWidth: 1, borderColor: colors.warning, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  heldText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },

  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  sectionTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  link: { fontSize: font.body, fontWeight: '600', color: colors.primaryInk },
  season: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: touch.min, paddingLeft: spacing.lg },
  log: { backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, marginTop: -spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowTime: { width: 72, fontSize: font.small, color: colors.textMuted, ...tabular },
  rowText: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text, ...tabular },
  rowVoid: { textDecorationLine: 'line-through', color: colors.textFaint },
  rowCache: { fontSize: font.small, color: colors.textMuted },
  voidTag: { fontSize: 12, fontWeight: '800', color: colors.danger, letterSpacing: 1 },
  muted: { fontSize: font.small, color: colors.textMuted, paddingVertical: spacing.md },
}));
