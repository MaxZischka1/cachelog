import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { NumberPad } from '../../../ui/planter/NumberPad';
import { today } from '../../../core/plan';
import { readersFor } from '../../../core/tally/receipts';
import { formatCount } from '../../../core/tally';
import type { ID, LogEntry } from '../../../core/types';
import { chooseSheet, showError } from '../../../ui/alerts';
import { List, ListRow } from '../../../ui/List';
import { Ridgeline } from '../../../ui/Ridgeline';
import { Button } from '../../../ui/Button';
import { usePlanterRadio } from '../../../ui/crewRadio';
import { fmtDay, speciesFromBlock } from '../../../ui/format';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { useLogWriter } from '../../../ui/hooks/useLogWriter';
import { useMyDay } from '../../../ui/hooks/useMyDay';
import { usePlanterData } from '../../../ui/hooks/usePlanter';
import { useSendUpdates } from '../../../ui/hooks/useSendUpdates';
import { deliveryText, useCountDelivery } from '../../../ui/hooks/useCountDelivery';
import { parseTreeCount } from '../../../ui/planter/treeCount';
import { createBagGuard } from '../../../ui/planter/bagGuard';
import { speciesForCache } from '../../../ui/planter/loadSelection';
import { DayStrip } from '../../../ui/planter/DayStrip';
import { PLAN_FOR_OTHER_ACCOUNT } from '../../../core/planterAccess';
import type { Held } from '../../../ui/planter/notice';
import { usePins } from '../../../ui/pins';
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
  const delivery = useCountDelivery(d.blockId);
  const flow = useImportFlow();
  const pins = usePins(d.blockId);
  // Short phones get a tighter pad so today's count stays in view.
  const { height, fontScale } = useWindowDimensions();
  const compact = height < 740 || fontScale > 1.2;
  const [guard] = useState(() => createBagGuard());
  const [held, setHeld] = useState<(Held & { id: number }) | null>(null);
  const lastSaved = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), 4000);
    return () => clearTimeout(timer);
  }, [held]);

  const publication = JSON.stringify([d.blockId, d.planter?.id, d.latest?.version, d.latest?.publishedAt, d.radioAssignment?.digest]);
  const [selection, setSelection] = useState<{ publication: string; cacheId?: ID; species?: string; amount?: number }>();
  const current = selection?.publication === publication ? selection : undefined;
  const cacheId = current?.cacheId ?? d.cache?.id ?? d.plan?.caches[0]?.id;
  const cache = d.plan?.caches.find((c) => c.id === cacheId);
  const speciesOptions = useMemo(() => {
    const fromCache = cache?.trees.map((t) => t.species) ?? [];
    const fromPiece = d.piece?.prescription?.species ?? [];
    const all = [...fromCache, ...fromPiece, ...speciesFromBlock(d.block, d.plan)];
    return [...new Set(all)];
  }, [cache, d.piece, d.block, d.plan]);

  const [expanded, setExpanded] = useState(false);
  const [undo, setUndo] = useState<Undoable | null>(null);
  const [choosingCache, setChoosingCache] = useState(false);
  const [flagging, setFlagging] = useState(false);
  const [entry, setEntry] = useState<{ publication: string; text: string }>();
  const customCount = parseTreeCount(entry?.text ?? '');
  const submitted = useRef(false);
  const [finishing, setFinishing] = useState(false);
  const [session, setSession] = useState<{ key: string; start: number }>();
  const sessionKey = JSON.stringify([day, d.blockId, d.planter?.id]);
  useFocusEffect(useCallback(() => {
    if (!d.planter || !d.plan) return;
    const start = Date.now();
    setSession((prev) => prev?.key === sessionKey ? prev : { key: sessionKey, start });
  }, [sessionKey, d.planter, d.plan]));
  const [voidTarget, setVoidTarget] = useState<LogEntry | null>(null);
  // Set by the Plan tab when a confirmation that started here sends the planter back.
  const { confirmed } = useLocalSearchParams<{ confirmed?: string }>();
  const [seenConfirmation, setSeenConfirmation] = useState<string>();
  if (confirmed && confirmed !== seenConfirmation) {
    setSeenConfirmation(confirmed);
    setHeld(null);
    setUndo({ id: confirmed, text: `Plan v${confirmed.split('.')[0]} confirmed` +
      (delivery?.online ? '. Your crew boss sees it when you have signal.' : ' on this phone.') });
  }

  const last = my.data?.last ?? null;
  const recentSpecies = last?.blockId === d.blockId ? last?.trees[0]?.species : undefined;
  const species = current?.species ?? speciesForCache(cache, speciesOptions, recentSpecies);
  const onSpecies = useCallback((species: string) => setSelection((prev) => ({
    ...(prev?.publication === publication ? prev : undefined), publication, species,
  })), [publication]);
  const onAmount = useCallback((amount: number) => setSelection((prev) => ({
    ...(prev?.publication === publication ? prev : undefined), publication, amount,
  })), [publication]);
  const onPickCache = useCallback(() => setChoosingCache(true), []);
  const onOther = useCallback(() => {
    submitted.current = false;
    setEntry({ publication, text: '' });
  }, [publication]);
  const onFinish = useCallback(() => setFinishing(true), []);
  const onFlag = useCallback(() => setFlagging(true), []);

  const planterId = d.planter?.id;

  /**
   * Logs on the tap: the count and the undo message appear first, the database write follows. If it
   * fails the count goes back and a message says so, so nothing is ever silently missing.
   */
  const onLog = useCallback((count: number) => {
    if (!planterId) return;
    const sp = species;
    if (!sp) return showError('Pick a species', 'Tap the species you bagged up.');
    if (!cacheId) return showError('No cache in this plan', 'Ask the crew boss to add a cache.');
    const started = guard.begin(`${cacheId}:${sp}:${count}`, Date.now());
    if (started === 'busy') return;
    if (started === 'repeat') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setHeld({ id: Date.now(), text: 'Duplicate held. Tap again for two.', entryId: lastSaved.current });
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
  }, [planterId, species, cacheId, guard, addNow, voidIt]);

  const submitTrees = () => {
    if (!customCount || submitted.current || entry?.publication !== publication || !cache || !species) return;
    submitted.current = true;
    setEntry(undefined);
    setSelection({ ...current, publication, amount: undefined });
    onLog(customCount);
  };

  const onVoidRow = useCallback(async (target: LogEntry) => {
    const picked = await chooseSheet('Void this bag-up?', 'It stays in your log, struck out, but no longer counts.', [
      ...VOID_REASONS.map((reason) => ({ label: reason, value: reason, destructive: true })),
      { label: 'Other reason…', value: 'other' },
    ]);
    if (picked === 'other') setVoidTarget(target);
    else if (picked) voidIt(target, picked, true).then(() => guard.reset()).catch((err) => showError('Could not void the bag-up', err, 'The bag-up still counts.'));
  }, [guard, voidIt, setVoidTarget]);

  if (d.loading) return <View style={styles.screen} />;

  if (!d.block || !d.plan || !d.planter || !planterId) {
    if (d.unmatched) return (
      <View style={styles.screen}>
        <TopBar title="Planting" />
        <ScrollView contentContainerStyle={styles.content}>
          <EmptyState title="Updated plan needed" message={PLAN_FOR_OTHER_ACCOUNT} />
          <Button title="Open plan file" variant="ghost" busy={flow.busy} onPress={flow.pick} />
        </ScrollView>
      </View>
    );
    return (
      <View style={styles.screen}>
        <TopBar title="Today" />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.intro}>
            <Ridgeline height={compact ? 130 : 174} />
            <View style={styles.introBody}>
              <Text accessibilityRole="header" style={styles.introTitle}>{d.upcoming ? 'Your next shift is saved' : 'Waiting for a plan'}</Text>
              <Text style={styles.introText}>{d.upcoming ? 'Preview your assignment on Plans. Tree logging opens on the day of the shift.' : 'Connect to download your assignment or open a shared plan from your crew boss.'}</Text>
              <Button title="View plans" variant="secondary" onPress={() => router.navigate('/planter')} />
              <Button title="Open plan file" size="big" busy={flow.busy} onPress={flow.pick} />
            </View>
          </View>
          <View style={styles.offline}>
            <Ionicons name="cloud-offline-outline" size={22} color={colors.textMuted} />
            <Text style={styles.help}>Counts save on this phone. On synced plans they also go to your crew boss when connected.</Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  const cacheNames = new Map(d.plan.caches.map((c) => [c.id, c.name] as const));
  const rows = [...(my.data?.bagups ?? []).map((e) => ({ e, voided: false })), ...(my.data?.voided ?? []).map((v) => ({ e: v.entry, voided: true }))]
    .sort((a, b) => b.e.createdAt.localeCompare(a.e.createdAt));

  // Whole dollars: it is an estimate until the boss tallies.
  const dollars = formatCount(Math.round((my.data?.cents ?? 0) / 100));
  const trees = my.data?.trees ?? 0;
  const vs = my.data?.yesterday != null ? trees - my.data.yesterday : null;
  const sessionTrees = (my.data?.bagups ?? [])
    .filter((bag) => bag.blockId === d.blockId && session?.key === sessionKey && Date.parse(bag.createdAt) >= session.start)
    .reduce((sum, bag) => sum + bag.trees.reduce((n, t) => n + t.count, 0), 0);
  const subtitle = [d.planter.name, fmtDay(day), d.block.name].join(' · ');
  // A plan published the evening before is upcoming, not old.
  const stale = d.plan.day < day;
  const upcoming = d.plan.day > day;
  const unread = !stale && !!d.latest && !pins.loading && !readersFor(d.latest, pins.log).has(planterId);
  const summary = [
    `$${dollars} est.`,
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
      <TopBar title="Planting" subtitle={subtitle} blockId={d.blockId} />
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
          {/* A new plan is news, so it reads as a banner under the assignment, not another grey button. */}
          {unread && !cardConfirms ? (
            <Pressable accessibilityRole="button" accessibilityHint="Opens the plan and its map" onPress={openPlan}
              style={({ pressed }) => [styles.planBanner, pressed && styles.pressed]}>
              <Ionicons name="document-text" size={22} color={colors.warning} />
              <View style={styles.flex}>
                <Text style={styles.hazardText}>New plan, version {d.latest?.version}</Text>
                <Text style={styles.assignmentMeta}>Read it and confirm</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          ) : null}
          {compact ? radioReview : null}

          <View style={styles.logHead}>
            {rows.length ? (
              <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse log' : 'Expand log'}
                accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.expand}>
                <Text style={styles.sectionTitle}>Bag-ups</Text>
                <Ionicons name={expanded ? 'contract-outline' : 'expand-outline'} size={19} color={colors.text} />
              </Pressable>
            ) : <Text style={styles.sectionTitle}>Bag-ups</Text>}
            <Pressable accessibilityRole="button" onPress={() => router.push('/planter/totals')} style={styles.season}>
              <Text style={styles.link}>Season</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primaryInk} />
            </Pressable>
          </View>
          <View style={styles.log}>
            {my.data && my.data.bagups.length === 0 && my.data.voided.length === 0 ? (
              <Text style={styles.muted}>Tap Add trees to enter a count, or choose a preset for repeat loads.</Text>
            ) : null}
            {rows.map(({ e, voided }) => (
              <BagRow key={e.id} entry={e} voided={voided} cacheName={voided ? '' : cacheNames.get(e.cacheId) ?? ''} onVoid={onVoidRow} />
            ))}
          </View>

        </ScrollView>
      </View>

      {expanded ? (
        <View style={styles.returnBar}>
          <Button title="Back to logging" onPress={() => setExpanded(false)} />
        </View>
      ) : (
        <LogPad
          speciesOptions={speciesOptions}
          species={species}
          cacheName={cache?.name}
          compact={compact}
          amount={current?.amount}
          loggedToday={!!my.data?.bagups.length}
          onAmount={onAmount}
          onSpecies={onSpecies}
          onLog={onLog}
          onPickCache={onPickCache}
          onOther={onOther}
          onFlag={onFlag}
          onFinish={onFinish}
          onSend={updates.send}
          sending={updates.sending}
        />
      )}

      <Sheet visible={choosingCache} title="Bagging up from" onClose={() => setChoosingCache(false)}>
        <Text style={styles.introText}>Choose the cache for your next loads. This leaves earlier entries and your assignment unchanged.</Text>
        {!d.plan.caches.length && <Text style={styles.introText}>Ask your crew boss to add a cache to the plan.</Text>}
        <List>
          {d.plan.caches.map((c) => (
            <ListRow key={c.id} title={c.name} icon="cube-outline" chevron={false}
              subtitle={[c.id === d.cache?.id ? 'Assigned' : null, c.trees.map(t => t.species).join(', ')].filter(Boolean).join(' · ')}
              accessibilityLabel={`${c.name}${c.id === cacheId ? ', selected' : ''}${c.id === d.cache?.id ? ', assigned' : ''}`}
              accessory={c.id === cacheId ? <Ionicons name="checkmark-circle" color={colors.primaryInk} size={26} /> : undefined}
              onPress={() => {
                setSelection({ ...current, publication, cacheId: c.id,
                  species: c.id === cacheId ? species : speciesForCache(c, speciesOptions, species),
                });
                setChoosingCache(false);
              }} />
          ))}
        </List>
      </Sheet>
      <QuickPinSheet visible={flagging} blockId={d.blockId} onClose={() => setFlagging(false)} onSaved={setUndo} online={!!delivery?.online} />

      <Sheet
        visible={entry?.publication === publication}
        title="Add trees"
        onClose={() => setEntry(undefined)}
        actions={
          <Button title={customCount ? `Add ${formatCount(customCount)} trees` : 'Add trees'}
            size="big" disabled={!customCount || !species || !cache} onPress={submitTrees} />
        }
      >
        <Text style={styles.introText}>{species} · {cache?.name}</Text>
        <Text accessibilityLabel="Tree count" accessibilityValue={{ text: entry?.text || '0' }}
          style={[styles.countInput, !entry?.text && { color: colors.textFaint }]}>
          {entry?.text ? formatCount(Number(entry.text)) : '0'}
        </Text>
        <NumberPad value={entry?.text ?? ''} onChange={(text) => setEntry((prev) => prev && { ...prev, text })} />
        {entry?.text && !customCount ? (
          <Text accessibilityRole="alert" style={styles.invalid}>Enter a whole number from 1 to 999,999,999.</Text>
        ) : (
          <Text style={styles.muted}>{formatCount(trees)} trees today{customCount ? `  →  ${formatCount(trees + customCount)} after this load` : ''}</Text>
        )}
      </Sheet>

      <Sheet visible={finishing} title="Finish planting?" onClose={() => setFinishing(false)}
        actions={<>
          <Button title="Finish planting" size="big" onPress={() => {
            setFinishing(false);
            setSelection(undefined);
            router.navigate('/planter');
            setSession(undefined);
          }} />
          <Button title="Keep planting" variant="secondary" onPress={() => setFinishing(false)} />
        </>}>
        <View style={styles.intro}>
          <Ridgeline height={110} />
          <View style={styles.introBody}>
            <Text style={styles.assignmentMeta}>{d.block.name} · {fmtDay(day)}</Text>
            <Text style={styles.introTitle}>{formatCount(trees)} trees today</Text>
            {trees > 0 ? <Text style={styles.introText}>Thanks for the hard work out there.</Text> : null}
            <Text style={styles.introText}>${dollars} estimated{sessionTrees > 0 && sessionTrees < trees ? ` · ${formatCount(sessionTrees)} since you opened Today` : ''}</Text>
          </View>
        </View>
        <Text style={styles.introText}>{deliveryText(delivery)}</Text>
        {delivery && !delivery.online ? <Button title="Share my day as a file" variant="secondary" busy={updates.sending} onPress={updates.send} /> : null}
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
  countInput: { ...tabular, fontSize: font.huge, fontWeight: '800', color: colors.text, textAlign: 'center', borderWidth: 2, borderColor: colors.primaryInk, borderRadius: radii.control, backgroundColor: colors.surface, padding: spacing.md },
  invalid: { ...typo.label, color: colors.danger },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  contentCompact: { gap: spacing.sm },
  flex: { flex: 1 },
  intro: { backgroundColor: colors.surface, borderRadius: radii.card, overflow: 'hidden' },
  introBody: { padding: spacing.lg, gap: spacing.md },
  introTitle: { ...typo.display, color: colors.text },
  introText: { ...typo.body, color: colors.text, lineHeight: 24 },
  offline: { flexDirection: 'row', gap: spacing.md, padding: spacing.md },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },

  hazard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, backgroundColor: colors.dangerBg, borderRadius: radii.control, borderWidth: 1, borderColor: colors.danger, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  planBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, backgroundColor: colors.warningBg, borderRadius: radii.control, borderWidth: 1, borderColor: colors.warning, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  hazardText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  hazardInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hazardInlineText: { flex: 1, fontSize: font.small, fontWeight: '700', color: colors.text },
  assignment: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.borderLight, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  assignmentCompact: { minHeight: touch.min, paddingVertical: 6 },
  assignmentStale: { borderLeftWidth: 4, borderLeftColor: colors.warning },
  assignmentTitle: { ...typo.label, color: colors.text },
  assignmentMeta: { fontSize: font.small, color: colors.textMuted },
  staleText: { color: colors.warning, fontWeight: '700' },

  expand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, paddingRight: spacing.md },
  returnBar: { padding: spacing.md, backgroundColor: colors.surface },
  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -spacing.sm },
  sectionTitle: { fontSize: font.large, fontWeight: '700', color: colors.text },
  link: { fontSize: font.body, fontWeight: '600', color: colors.primaryInk },
  season: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: touch.min, paddingLeft: spacing.lg },
  log: { backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, marginTop: -spacing.sm },
  muted: { fontSize: font.small, color: colors.textMuted, paddingVertical: spacing.md },
  help: { ...typo.subhead, flex: 1, lineHeight: 21, color: colors.textMuted },
}));
