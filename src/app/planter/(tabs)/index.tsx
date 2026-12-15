import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { today } from '../../../core/plan';
import { readersFor } from '../../../core/tally/receipts';
import { formatCount } from '../../../core/tally';
import type { BagUpEntry, ID, LogEntry } from '../../../core/types';
import { chooseSheet, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { usePlanterRadio } from '../../../ui/crewRadio';
import { fmtDay, speciesFromBlock } from '../../../ui/format';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { useLogWriter } from '../../../ui/hooks/useLogWriter';
import { useMyDay } from '../../../ui/hooks/useMyDay';
import { usePlanterData } from '../../../ui/hooks/usePlanter';
import { useSendUpdates } from '../../../ui/hooks/useSendUpdates';
import { NumberField } from '../../../ui/NumberField';
import { createBagGuard } from '../../../ui/planter/bagGuard';
import { DayStrip } from '../../../ui/planter/DayStrip';
import { NameList } from '../../../ui/planter/NameList';
import type { Held } from '../../../ui/planter/notice';
import { usePins } from '../../../ui/pins';
import { matchPlanter } from '../../../ui/planterMatch';
import { BagRow } from '../../../ui/planter/BagRow';
import { LogPad } from '../../../ui/planter/LogPad';
import { QuickPinSheet } from '../../../ui/planter/QuickPin';
import { hazardLines } from '../../../ui/safety';
import { TabContent } from '../../../ui/planter/TabContent';
import { TopBar } from '../../../ui/planter/TopBar';
import { EmptyState } from '../../../ui/Section';
import type { Undoable } from '../../../ui/UndoToast';
import { Sheet, TextPromptSheet } from '../../../ui/Sheet';
import { makeStyles, useColors } from '../../../ui/appearance';
import { font, radii, spacing, tabular, touch, typo } from '../../../ui/theme';

const VOID_REASONS = ['Logged twice', 'Wrong amount', 'Wrong species or cache'];

/**
 * Today: the planter's numbers and the bag-up log. The logging pad is fixed above the tab bar, so
 * a button is always in the same place whatever appears above it. Select the load once, then log each
 * bag-up with one tap. Mistakes are undone, never confirmed.
 */
export default function Today() {
  return <TabContent><TodayContent /></TabContent>;
}

function TodayContent() {
  const colors = useColors();
  const styles = useStyles();
  const d = usePlanterData();
  const radio = usePlanterRadio();
  const day = today();
  const my = useMyDay(d.planter?.id);
  const { addNow, voidIt } = useLogWriter(d.blockId, day);
  const updates = useSendUpdates(d.blockId);
  const flow = useImportFlow();
  const pins = usePins(d.blockId);
  // Short phones get a tighter pad so today's count stays in view.
  const compact = useWindowDimensions().height < 740;
  const [guard] = useState(() => createBagGuard());
  const [held, setHeld] = useState<(Held & { id: number }) | null>(null);
  const lastSaved = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), 4000);
    return () => clearTimeout(timer);
  }, [held]);

  const speciesOptions = useMemo(() => {
    const fromCache = d.cache?.trees.map((t) => t.species) ?? [];
    const fromPiece = d.piece?.prescription?.species ?? [];
    const all = [...fromCache, ...fromPiece, ...speciesFromBlock(d.block, d.plan)];
    return [...new Set(all)];
  }, [d.cache, d.piece, d.block, d.plan]);

  const publication = JSON.stringify([d.blockId, d.planter?.id, d.latest?.version, d.latest?.publishedAt, d.radioAssignment?.digest]);
  const [selection, setSelection] = useState<{ publication: string; cacheId?: ID; species?: string; amount?: number }>();
  const current = selection?.publication === publication ? selection : undefined;
  const cacheId = current?.cacheId ?? d.cache?.id ?? d.plan?.caches[0]?.id;
  const [undo, setUndo] = useState<Undoable | null>(null);
  const [flagging, setFlagging] = useState(false);
  const [custom, setCustom] = useState(false);
  const [customCount, setCustomCount] = useState<number | undefined>();
  const [voidTarget, setVoidTarget] = useState<LogEntry | null>(null);
  // Set by the Plan tab when a confirmation that started here sends the planter back.
  const { confirmed } = useLocalSearchParams<{ confirmed?: string }>();
  useEffect(() => {
    if (!confirmed) return;
    setHeld(null);
    setUndo({ id: confirmed, text: `Plan v${confirmed.split('.')[0]} confirmed on this phone, not sent yet` });
  }, [confirmed]);

  const last = my.data?.last ?? null;
  const recentSpecies = last?.trees[0]?.species;
  const species = current?.species ?? (recentSpecies && speciesOptions.includes(recentSpecies) ? recentSpecies : speciesOptions[0]);
  // The name typed at setup usually is the roster name: don't ask twice.
  const match = !d.planter && d.plan && d.settings ? matchPlanter(d.settings.userName, d.plan.planters) : undefined;
  const matchId = match?.id;
  useEffect(() => {
    if (matchId) d.update({ planterId: matchId }).catch((e) => showError('Could not save your name', e));
  }, [matchId, d.update]);

  // The pad and the rows take handlers that never change, so a tap does not redraw them. The refs
  // are pointed at this render's closures once they exist, below.
  const act = useRef<{ log: (count: number) => void; pickCache: () => void; voidRow: (e: BagUpEntry) => void }>({ log: () => {}, pickCache: () => {}, voidRow: () => {} });
  const onSpecies = useCallback((species: string) => setSelection((prev) => ({
    ...(prev?.publication === publication ? prev : undefined), publication, species,
  })), [publication]);
  const onAmount = useCallback((amount: number) => setSelection((prev) => ({
    ...(prev?.publication === publication ? prev : undefined), publication, amount,
  })), [publication]);
  const onLog = useCallback((count: number) => act.current.log(count), []);
  const onPickCache = useCallback(() => act.current.pickCache(), []);
  const onOther = useCallback(() => { setCustomCount(undefined); setCustom(true); }, []);
  const onFlag = useCallback(() => setFlagging(true), []);
  const onVoidRow = useCallback((e: BagUpEntry) => act.current.voidRow(e), []);

  if (d.loading) return <View style={styles.screen} />;

  if (!d.block || !d.plan) {
    return (
      <View style={styles.screen}>
        <TopBar title="Today" />
        <EmptyState icon="document-text-outline" title="No plan on this phone yet" message="Your crew boss sends the day’s plan as a file, for example by AirDrop. Open it from there, or tap below.">
          <Button title="Open plan file" size="big" busy={flow.busy} onPress={flow.pick} style={styles.wide} />
          <Text style={styles.help}>You log bag-ups here, with or without signal. At the end of the day, “Send my day” makes a file to get back to your crew boss.</Text>
        </EmptyState>
      </View>
    );
  }

  if (!d.planter) {
    return (
      <View style={styles.screen}>
        <TopBar title="I am…" subtitle={`Tap your name · ${d.block.name}`} blockId={d.blockId} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <NameList planters={d.plan.planters} onPick={(id) => d.update({ planterId: id }).catch((e) => showError('Could not save', e))} />
          {d.plan.planters.length === 0 ? <EmptyState title="No names on this plan" message="Ask your crew boss to add you and send the plan file again." /> : null}
          <Button title="Open plan file" variant="ghost" busy={flow.busy} onPress={flow.pick} />
        </ScrollView>
      </View>
    );
  }

  const planterId = d.planter.id;
  const cache = d.plan.caches.find((c) => c.id === cacheId) ?? null;

  /**
   * Logs on the tap: the count and the undo message appear first, the database write follows. If it
   * fails the count goes back and a message says so, so nothing is ever silently missing.
   */
  const log = (count: number, sp: string | undefined = species) => {
    if (!sp) return showError('Pick a species', 'Tap the species you bagged up.');
    if (!cacheId) return showError('No cache in this plan', 'Ask the crew boss to add a cache.');
    const started = guard.begin(`${cacheId}:${sp}:${count}`, Date.now());
    if (started === 'busy') return;
    if (started === 'repeat') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setHeld({ id: Date.now(), text: 'Not logged again. Tap once more if you bagged two.', entryId: lastSaved.current });
      return;
    }
    let made: ReturnType<typeof addNow>;
    try {
      made = addNow('bagup', { planterId, cacheId, trees: [{ species: sp, count }] });
    } catch (err) {
      guard.end(false, Date.now());
      return showError('Could not log the bag-up', err);
    }
    const { entry: e, saved } = made;
    guard.end(true, Date.now());
    lastSaved.current = e.id;
    setHeld(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setUndo({
      id: e.id,
      text: `Logged +${formatCount(count)} ${sp}`,
      undo: () => {
        setHeld(null);
        voidIt(e, 'Undone right after logging', true).then(() => guard.reset()).catch((err) => showError('Could not undo', err, 'The bag-up still counts.'));
      },
    });
    saved.catch((err) => {
      guard.reset();
      if (lastSaved.current === e.id) lastSaved.current = undefined;
      setUndo((u) => (u?.id === e.id ? null : u));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      showError(`Could not save +${formatCount(count)} ${sp}`, err, 'It is not in your count. Tap again to log it.');
    });
  };

  const voidBagUp = async (target: LogEntry) => {
    const picked = await chooseSheet('Void this bag-up?', 'It stays in your log, struck out, but no longer counts.', [
      ...VOID_REASONS.map((reason) => ({ label: reason, value: reason, destructive: true })),
      { label: 'Other reason…', value: 'other' },
    ]);
    if (picked === 'other') setVoidTarget(target);
    else if (picked) voidIt(target, picked, true).then(() => guard.reset()).catch((err) => showError('Could not void the bag-up', err, 'The bag-up still counts.'));
  };

  const pickCache = async () => {
    const id = await chooseSheet(
      'Bagging up from',
      undefined,
      d.plan!.caches.map((c) => ({ label: c.id === d.cache?.id ? `${c.name} (yours)` : c.name, value: c.id })),
    );
    if (id) setSelection({ ...current, publication, cacheId: id });
  };

  act.current.log = log;
  act.current.pickCache = pickCache;
  act.current.voidRow = voidBagUp;
  const cacheNames = new Map(d.plan.caches.map((c) => [c.id, c.name] as const));
  const rows = [...(my.data?.bagups ?? []).map((e) => ({ e, voided: false })), ...(my.data?.voided ?? []).map((v) => ({ e: v.entry, voided: true }))]
    .sort((a, b) => b.e.createdAt.localeCompare(a.e.createdAt));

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

  const hazards = hazardLines(d.plan.hazards, pins.open);
  const hazardText = hazards.length ? `${hazards[0]}${hazards.length > 1 ? `  +${hazards.length - 1} more` : ''}` : null;
  // A short phone has no room for a separate confirm button, so the assignment card carries it.
  const cardConfirms = compact && unread && !d.radioAssignment;
  // Confirming happens on the Plan tab, where the changes are; coming from here, it brings you back.
  const openPlan = () => router.navigate(unread ? { pathname: '/planter/plan', params: { from: 'bagup' } } : '/planter/plan');
  const radioReview = radio?.canReviewIncoming ? (
    <Button
      title="Review new assignment"
      subtitle={[radio.incomingPiece?.name, radio.incomingCache?.name].filter(Boolean).join(' · ')}
      size="big"
      onPress={() => router.push({ pathname: '/mesh', params: { blockId: d.blockId } })}
    />
  ) : null;

  return (
    <View style={styles.screen}>
      <TopBar title="Today" subtitle={subtitle} blockId={d.blockId} />
      <DayStrip trees={trees} summary={summary} compact={compact} item={undo} held={held} onDone={() => setUndo(null)} />
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.content, compact && styles.contentCompact]}>
          {/* A short phone keeps the assignment and its hazard line first. */}
          {compact ? null : radioReview}

          {hazardText && !compact ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Hazards: ${hazards.join('. ')}`} accessibilityHint="Opens the plan" onPress={openPlan} style={({ pressed }) => [styles.hazard, pressed && styles.pressed]}>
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
              else openPlan();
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
          {unread && !cardConfirms ? <Button title={`Read and confirm plan v${d.latest?.version}`} variant="secondary" onPress={openPlan} /> : null}
          {compact ? radioReview : null}

          <View style={styles.logHead}>
            <Text style={styles.sectionTitle}>Bag-ups</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/planter/totals')} style={styles.season}>
              <Text style={styles.link}>Season</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primaryInk} />
            </Pressable>
          </View>
          <View style={styles.log}>
            {my.data && my.data.bagups.length === 0 && my.data.voided.length === 0 ? (
              <Text style={styles.muted}>Nothing yet today. Choose a load, then tap Log bag-up. Each tap saves one bag-up on this phone. At the end of the day, tap “Send my day” and get the file to your crew boss, for example by AirDrop.</Text>
            ) : null}
            {rows.map(({ e, voided }) => (
              <BagRow key={e.id} entry={e} voided={voided} cacheName={voided ? '' : cacheNames.get(e.cacheId) ?? ''} onVoid={onVoidRow} />
            ))}
          </View>

          <Button title="Send my day" subtitle="To your crew boss" variant="secondary" busy={updates.sending} onPress={updates.send} />
        </ScrollView>
      </View>

      <LogPad
        speciesOptions={speciesOptions}
        species={species}
        cacheName={cache?.name}
        compact={compact}
        amount={current?.amount ?? lastTrees?.count}
        onAmount={onAmount}
        onSpecies={onSpecies}
        onLog={onLog}
        onPickCache={onPickCache}
        onOther={onOther}
        onFlag={onFlag}
      />

      <QuickPinSheet visible={flagging} blockId={d.blockId} onClose={() => setFlagging(false)} onSaved={setUndo} />

      <Sheet
        visible={custom}
        title={`Other amount${species ? ` · ${species}` : ''}`}
        onClose={() => setCustom(false)}
        actions={
          <Button
            title={customCount ? `Use ${formatCount(customCount)} trees` : 'Use amount'}
            size="big"
            disabled={!customCount}
            onPress={() => {
              setCustom(false);
              if (customCount) onAmount(customCount);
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
          if (t) voidIt(t, reason, true).then(() => guard.reset()).catch((err) => showError('Could not void the bag-up', err, 'The bag-up still counts.'));
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  contentCompact: { gap: spacing.sm },
  flex: { flex: 1 },
  wide: { alignSelf: 'stretch' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },


  summary: { fontSize: font.body, fontWeight: '600', color: colors.textMuted, ...tabular },
  hazard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, backgroundColor: colors.dangerBg, borderRadius: radii.control, borderWidth: 1, borderColor: colors.danger, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  hazardText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  hazardInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hazardInlineText: { flex: 1, fontSize: font.small, fontWeight: '700', color: colors.text },
  assignment: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  assignmentCompact: { minHeight: touch.min, paddingVertical: 6 },
  assignmentStale: { backgroundColor: colors.warningBg },
  assignmentTitle: { ...typo.headline, color: colors.text },
  assignmentMeta: { fontSize: font.small, color: colors.textMuted },
  staleText: { color: colors.warning, fontWeight: '700' },




  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  sectionTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  link: { fontSize: font.body, fontWeight: '600', color: colors.primaryInk },
  season: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: touch.min, paddingLeft: spacing.lg },
  log: { backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, marginTop: -spacing.sm },
  muted: { fontSize: font.small, color: colors.textMuted, paddingVertical: spacing.md },
  help: { fontSize: font.small, color: colors.textMuted, textAlign: 'center' },
}));
