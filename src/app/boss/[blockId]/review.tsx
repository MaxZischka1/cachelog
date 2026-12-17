import { useAccount } from '../../../ui/accountContext';
import { reconcileCrew } from '../../../ui/plan/crewEdits';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { assignmentFor, serializeSuggestion, SUGGESTION_FILE_EXTENSION } from '../../../core/plan';
import { shareTextFile } from '../../../ui/files';
import { fmtDay, safeFileName } from '../../../ui/format';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { carriedNotes, crewLines, otherChanges } from '../../../core/plan/reviewList';
import { BlockMap } from '../../../map';
import { confirm, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { withProgress } from '../../../ui/taskProgress';
import { deliveryNotice, usePlanDraft } from '../../../ui/hooks/usePlanDraft';
import { missingEmergency } from '../../../ui/safety';
import { TextField } from '../../../ui/NumberField';
import { setPlanNotes } from '../../../ui/planEdits';
import { Screen } from '../../../ui/Screen';
import { EmptyState, Flag, Muted, Section } from '../../../ui/Section';
import { makeStyles, useColors } from '../../../ui/appearance';
import { font, radius, spacing, touch } from '../../../ui/theme';

/** Review the draft as a plain-language diff + ghosted map, then publish a numbered version. */
export default function ReviewScreen() {
  const { members } = useAccount();
  const styles = useStyles();
  const colors = useColors();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const plan = usePlanDraft(blockId);
  const [message, setMessage] = useState('');
  /** Notes being typed; undefined until the field is touched. */
  const [notes, setNotes] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string[] | null>(null);

  const allIds = useMemo(() => [...new Set(plan.changes.flatMap((c) => c.ids))], [plan.changes]);
  const home = `/boss/${blockId}`;

  const carried = plan.draft ? carriedNotes(plan.draft.content, plan.latest?.content ?? null) : undefined;
  const saveNotes = async () => {
    // A note copied from the last day is not sent again unless the boss keeps it.
    const next = notes ?? (carried ? '' : undefined);
    if (next !== undefined && next.trim() !== (plan.draft?.content.notes ?? '')) await plan.edit(setPlanNotes(next));
  };

  const doPublish = async () => {
    setBusy(true);
    try {
      // The field may still have focus, so its blur has not saved yet.
      await withProgress('Publishing the plan…', async () => {
        await saveNotes();
        return plan.publishDraft(message);
      });
      router.dismissTo(home);
      router.push({ pathname: '/boss/[blockId]/share', params: { blockId } });
    } catch (e) {
      showError('Could not publish', e);
    } finally {
      setBusy(false);
    }
  };

  // For a second crew boss or foreman: send the draft to whoever publishes, instead of publishing here.
  const doSuggest = async () => {
    setBusy(true);
    try {
      const s = await plan.makeDraftSuggestion(message);
      await shareTextFile(`${safeFileName(s.author)}-${safeFileName(s.blockName)}${SUGGESTION_FILE_EXTENSION}`, serializeSuggestion(s), {
        mimeType: 'application/json',
        UTI: 'com.cachelog.file',
        dialogTitle: 'Send suggestion',
      });
    } catch (e) {
      showError('Could not send the suggestion', e);
    } finally {
      setBusy(false);
    }
  };

  const doDiscard = async () => {
    if (!(await confirm('Discard draft?', 'All unpublished changes will be lost. The published plan stays as it is.', 'Discard', true))) return;
    try {
      await plan.discard();
      router.dismissTo(home);
    } catch (e) {
      showError('Could not discard the draft', e);
    }
  };

  if (plan.loading) return <Screen>{null}</Screen>;
  if (!plan.block || !plan.draft) {
    return (
      <Screen>
        <EmptyState title="No draft" message="Open Plan to make changes first." />
      </Screen>
    );
  }

  const content = plan.draft.content;
  const staleCrew = reconcileCrew(content, members) !== content;
  const notesChanged = (notes !== undefined && notes.trim() !== (content.notes ?? '')) || (notes === undefined && !!carried);
  const crew = crewLines(content, plan.latest?.content ?? null);
  const others = otherChanges(plan.changes);
  const sendTitle = content.planters.length
    ? `Send plan to ${content.planters.length} planter${content.planters.length === 1 ? '' : 's'}`
    : 'Publish plan';
  const missing = missingEmergency(plan.block.emergency);
  const cacheIds = new Set(content.caches.map(cache => cache.id));
  const withoutCache = content.planters.filter(planter => {
    const cacheId = assignmentFor(content, planter.id)?.cacheId;
    return !cacheId || !cacheIds.has(cacheId);
  });

  return (
    <Screen
      footer={
        <>
          <Button title={sendTitle} subtitle={`${fmtDay(plan.draft.content.day)} · version ${(plan.latest?.version ?? 0) + 1}`} size="big" disabled={staleCrew || (!plan.dirty && !notesChanged)} busy={busy} onPress={doPublish} />
          <Button title="Send as a suggestion instead" size="small" variant="ghost" accessibilityLabel="Send as a suggestion to whoever publishes this block's plan" disabled={staleCrew || !plan.dirty || busy} onPress={doSuggest} />
        </>
      }
    >
      <Stack.Screen options={{ title: 'Review changes' }} />
      {staleCrew && <Card title="Crew update required" tone="warning">
        <Text style={styles.change}>Check the people and assignments on this plan before publishing.</Text>
        <Button title="Review crew" variant="secondary"
          onPress={() => router.dismissTo({ pathname: '/boss/[blockId]/plan', params: { blockId, tab: 'crew' } })} />
      </Card>}
      {!staleCrew && <Card title="Account delivery"><Muted>{deliveryNotice(content)}</Muted></Card>}
      <View style={styles.mapWrap}>
        <BlockMap
          block={plan.block}
          plan={plan.draft.content}
          ghostPlan={plan.latest?.content ?? null}
          highlightIds={focus ?? allIds}
          showUserLocation={false}
          style={styles.map}
        />
      </View>
      {missing.length ? (
        <Card title="Emergency card is incomplete" tone="warning">
          <Text style={styles.change}>Missing: {missing.join(', ')}</Text>
          <Button title="Add emergency details" size="small" variant="secondary" onPress={() => router.push(`/boss/block-form?blockId=${blockId}`)} />
        </Card>
      ) : null}
      {withoutCache.length ? (
        <Card title="No starting cache" tone="warning">
          <Text style={styles.change}>{withoutCache.map(planter => planter.name).join(', ')}</Text>
          <Button title="Edit crew assignments" size="small" variant="secondary"
            onPress={() => router.dismissTo({ pathname: '/boss/[blockId]/plan', params: { blockId, tab: 'crew' } })} />
        </Card>
      ) : null}
      {plan.mergeNotes.length ? (
        <Section title="The plan changed while you were drafting">
          <Muted>Your draft was moved onto v{plan.latest?.version}. Check these:</Muted>
          {plan.mergeNotes.map((t, i) => (
            <Flag key={i} text={t} />
          ))}
        </Section>
      ) : null}
      {crew.length ? (
        <Section title="Who goes where">
          {crew.map((l) => (
            <Pressable key={l.planterId} accessibilityRole="button" accessibilityHint="Shows them on the map" onPress={() => {
              const a = content.assignments.find((x) => x.planterId === l.planterId);
              const ids = [a?.pieceId, a?.cacheId].filter((x): x is string => !!x);
              setFocus(ids.length ? ids : null);
            }} style={styles.row}>
              <Text style={styles.rowText}>
                <Text style={styles.rowName}>{l.name}:</Text> {l.where}{l.changed && plan.latest ? ' (new)' : ''}
              </Text>
            </Pressable>
          ))}
        </Section>
      ) : null}
      <Section title={plan.latest ? `Other changes since version ${plan.latest.version}` : 'On this plan'} right={focus ? <Button title="Show all" size="small" variant="ghost" onPress={() => setFocus(null)} /> : undefined}>
        {others.length === 0 ? <Muted>{plan.changes.length ? 'Nothing else changed.' : 'The draft matches the published plan.'}</Muted> : null}
        {others.map((c, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityHint="Shows it on the map" disabled={!c.ids.length} onPress={() => setFocus(c.ids)} style={styles.row}>
            <Text style={styles.rowText}>{c.text}</Text>
            {c.ids.length ? <Ionicons name="locate-outline" size={18} color={focus && c.ids.every((id) => focus.includes(id)) ? colors.primaryInk : colors.textMuted} /> : null}
          </Pressable>
        ))}
      </Section>
      <TextField
        label="Note for the crew today"
        value={notes ?? (carried ? '' : content.notes ?? '')}
        onChangeText={setNotes}
        onBlur={() => saveNotes().catch((e) => showError('Could not save notes', e))}
        placeholder={carried ? `Last plan: ${carried}` : 'e.g. Truck leaves 6:15. Heli lift at 10.'}
        multiline
      />
      {carried && notes === undefined ? <Button title="Use the last plan's note" size="small" variant="ghost" onPress={() => setNotes(carried)} /> : null}
      <TextField label="What changed, in a line (optional)" value={message} onChangeText={setMessage} placeholder="e.g. Jess moved to piece 6, wasps at cache 2" multiline />
      <Button title="Discard this draft" size="small" variant="remove" onPress={doDiscard} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  mapWrap: { height: 240, borderRadius: radius, overflow: 'hidden', borderWidth: 2, borderColor: colors.border },
  map: { flex: 1 },
  change: { fontSize: font.large, fontWeight: '700', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.separator },
  rowText: { flex: 1, fontSize: font.body, color: colors.text },
  rowName: { fontWeight: '700' },
}));
