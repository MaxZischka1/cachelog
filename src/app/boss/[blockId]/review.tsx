import { useAccount } from '../../../ui/accountContext';
import { reconcileCrew } from '../../../ui/plan/crewEdits';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { assignmentFor, serializeSuggestion, SUGGESTION_FILE_EXTENSION } from '../../../core/plan';
import { shareTextFile } from '../../../ui/files';
import { fmtDay, safeFileName } from '../../../ui/format';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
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
import { makeStyles } from '../../../ui/appearance';
import { font, radius, spacing } from '../../../ui/theme';

/** Review the draft as a plain-language diff + ghosted map, then publish a numbered version. */
export default function ReviewScreen() {
  const { members } = useAccount();
  const styles = useStyles();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const plan = usePlanDraft(blockId);
  const [message, setMessage] = useState('');
  /** Notes being typed; undefined until the field is touched. */
  const [notes, setNotes] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<string[] | null>(null);

  const allIds = useMemo(() => [...new Set(plan.changes.flatMap((c) => c.ids))], [plan.changes]);
  const home = `/boss/${blockId}`;

  const saveNotes = async () => {
    if (notes !== undefined && notes.trim() !== (plan.draft?.content.notes ?? '')) await plan.edit(setPlanNotes(notes));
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
  const notesChanged = notes !== undefined && notes.trim() !== (content.notes ?? '');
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
          <Button title={`Publish v${(plan.latest?.version ?? 0) + 1}${content.planters.length ? " and send" : ""}`} subtitle={fmtDay(plan.draft.content.day)} size="big" disabled={staleCrew || (!plan.dirty && !notesChanged)} busy={busy} onPress={doPublish} />
          <View style={styles.minor}>
            <Button style={styles.flex} title="Suggest instead" size="small" variant="ghost" accessibilityLabel="Send as a suggestion to whoever publishes this block's plan" disabled={staleCrew || !plan.dirty || busy} onPress={doSuggest} />
            <Button style={styles.flex} title="Discard draft" size="small" variant="ghost" onPress={doDiscard} />
          </View>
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
      <Section title={plan.latest ? `Changes since v${plan.latest.version}` : 'First version'} right={focus ? <Button title="Show all" size="small" variant="ghost" onPress={() => setFocus(null)} /> : undefined}>
        {plan.changes.length === 0 ? <EmptyState title="No changes" message="The draft matches the published plan." /> : null}
        {plan.changes.map((c, i) => (
          <Card key={i} onPress={c.ids.length ? () => setFocus(c.ids) : undefined} tone={focus && c.ids.every((id) => focus.includes(id)) ? 'ok' : 'normal'}>
            <Text style={styles.change}>{c.text}</Text>
          </Card>
        ))}
      </Section>
      <TextField
        label="Notes on today's plan"
        value={notes ?? content.notes ?? ''}
        onChangeText={setNotes}
        onBlur={() => saveNotes().catch((e) => showError('Could not save notes', e))}
        placeholder="e.g. Truck leaves 6:15. Heli lift at 10."
        multiline
      />
      <TextField label="What changed, in a line (optional)" value={message} onChangeText={setMessage} placeholder="e.g. Jess moved to piece 6, wasps at cache 2" multiline />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  mapWrap: { height: 240, borderRadius: radius, overflow: 'hidden', borderWidth: 2, borderColor: colors.border },
  map: { flex: 1 },
  flex: { flex: 1 },
  minor: { flexDirection: 'row', gap: spacing.sm },
  change: { fontSize: font.large, fontWeight: '700', color: colors.text },
}));
