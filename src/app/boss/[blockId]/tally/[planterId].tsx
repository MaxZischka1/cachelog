import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { assignmentFor, today } from '../../../../core/plan';
import { formatCents, pricesToSave } from '../../../../core/tally';
import type { ID, LogEntry, SpeciesCount } from '../../../../core/types';
import { showError } from '../../../../ui/alerts';
import { Button } from '../../../../ui/Button';
import { Card } from '../../../../ui/Card';
import { EntryList } from '../../../../ui/EntryList';
import { fmtCountsInline, fmtDay, fmtInt, speciesFromBlock } from '../../../../ui/format';
import { useDayData, useLogWriter } from '../../../../ui/hooks/useLogWriter';
import { ChipPicker } from '../../../../ui/Pickers';
import { Screen } from '../../../../ui/Screen';
import { Body, EmptyState, Flag, InfoRow, Muted, Section } from '../../../../ui/Section';
import { cleanCounts, SpeciesCountsEditor, totalCount } from '../../../../ui/SpeciesCountsEditor';

/** Tally entry for one planter: piece + trees by species. Corrections = void + new entry. */
export default function PlanterTally() {
  const { blockId, planterId, day: dayParam } = useLocalSearchParams<{ blockId: string; planterId: string; day?: string }>();
  const day = dayParam || today();
  return <TallyForm key={JSON.stringify([blockId, planterId, day])} blockId={blockId} planterId={planterId} day={day} />;
}

function TallyForm({ blockId, planterId, day }: { blockId: ID; planterId: ID; day: string }) {
  const { block, plan, planNote, summary, log } = useDayData(blockId, day);
  const { add, voidIt } = useLogWriter(blockId, day);
  const [selectedPiece, setPieceId] = useState<ID | undefined>();
  const [editedTrees, setTrees] = useState<SpeciesCount[]>();
  const [busy, setBusy] = useState(false);
  /** What was just saved; the form stays out of the way until the boss asks for another entry. */
  const [saved, setSaved] = useState<string | undefined>();

  const planter = plan?.planters.find((p) => p.id === planterId);
  const pd = summary?.planters.find((p) => p.planterId === planterId);
  const species = useMemo(() => speciesFromBlock(block, plan), [block, plan]);

  // Include late bag-ups until the boss edits the counts. Keep each planter’s edits separate.
  const assignment = plan && assignmentFor(plan, planterId);
  const pieceId = selectedPiece ?? assignment?.pieceId ?? plan?.pieces[0]?.id;
  const prefilled = !editedTrees && !!pd?.bagged.length && !pd.tallied.length;
  const trees = useMemo(() => {
    if (editedTrees) return editedTrees;
    if (prefilled && pd) return pd.bagged.map(t => ({ ...t }));
    const rx = plan?.pieces.find(p => p.id === pieceId)?.prescription?.species;
    const bagged = pd?.bagged.map(t => t.species);
    const defaults = bagged?.length ? bagged : rx?.length ? rx : species.slice(0, 1);
    return defaults.map(s => ({ species: s, count: 0 }));
  }, [editedTrees, prefilled, pd, plan, pieceId, species]);

  // The next planter in the crew list who has no tally yet, so 18 planters are not 18 round trips.
  const next = summary?.planters.find((p) => p.planterId !== planterId && !p.tallied.length);
  const goNext = () => next && router.replace({ pathname: '/boss/[blockId]/tally/[planterId]', params: { blockId, planterId: next.planterId, day } });

  if (!plan || !block) return <Screen>{null}</Screen>;
  if (!planter) return <Screen><EmptyState title="Planter not in this plan" /></Screen>;

  const save = async () => {
    const clean = cleanCounts(trees);
    if (!pieceId) return showError('Pick a piece', 'Which piece were these trees planted in?');
    if (clean.length === 0) return showError('No trees entered', 'Enter a count for at least one species.');
    setBusy(true);
    try {
      await add('tally', { planterId, pieceId, trees: clean, pricesCents: pricesToSave(block) });
      setTrees(clean.map((t) => ({ species: t.species, count: 0 })));
      const piece = plan.pieces.find((p) => p.id === pieceId)?.name;
      setSaved(`${fmtCountsInline(clean)}${piece ? ` on ${piece}` : ''}`);
    } catch (e) {
      showError('Could not save the tally', e);
    } finally {
      setBusy(false);
    }
  };

  const describe = (e: LogEntry) => {
    if (e.type === 'tally') return `Tally ${plan.pieces.find((p) => p.id === e.pieceId)?.name ?? 'piece'}: ${fmtCountsInline(e.trees)}`;
    if (e.type === 'bagup') return `Bag-up at ${plan.caches.find((c) => c.id === e.cacheId)?.name ?? 'cache'}: ${fmtCountsInline(e.trees)}`;
    return e.type;
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: `${planter.name} · ${fmtDay(day)}` }} />
      {planNote ? <Muted>{planNote}</Muted> : null}
      {pd ? (
        <Card tone={!pd.tallied.length ? 'normal' : pd.flags.length ? 'warning' : 'ok'}>
          <InfoRow label="Bagged" value={pd.bagged.length ? fmtCountsInline(pd.bagged) : '0'} big />
          <InfoRow label="Tallied" value={pd.tallied.length ? fmtInt(pd.totalTallied) : 'Not yet'} big />
          {pd.tallied.length ? <InfoRow label={pd.unpriced.length ? 'Priced trees only' : 'Earnings'} value={formatCents(pd.earningsCents)} /> : null}
          {pd.flags.filter((f) => f !== 'No tally yet').map((f, i) => <Flag key={i} text={f} />)}
        </Card>
      ) : null}

      {saved ? (
        <Card title={`Saved for ${planter.name}`} tone="ok">
          <Body>{saved}</Body>
          {next ? <Button title={`Next: ${next.name}`} size="big" onPress={goNext} /> : <Button title="Back to tallies" size="big" onPress={() => router.back()} />}
          <Button title={`Add another tally for ${planter.name}`} variant="ghost" onPress={() => setSaved(undefined)} />
        </Card>
      ) : plan.pieces.length === 0 ? (
        <EmptyState title="Add a piece to record tallies" message="This plan has no planting pieces. Add a piece and publish the plan for this day before saving a tally.">
          <Button title="Edit plan" onPress={() => router.push({ pathname: '/boss/[blockId]/plan', params: { blockId, day } })} />
        </EmptyState>
      ) : (
        <>
          <Section title="Piece">
            <ChipPicker options={plan.pieces.map((p) => ({ value: p.id, label: p.name }))} value={pieceId} onChange={setPieceId} />
          </Section>
          <Section title="Trees planted">
            {prefilled ? <Muted>Filled in from today’s bag-ups. Check the count, then save.</Muted> : null}
            <SpeciesCountsEditor value={trees} onChange={setTrees} speciesOptions={species} />
          </Section>
          <Button title={`Save tally (${fmtInt(totalCount(trees))})`} size="big" busy={busy} disabled={!pieceId || totalCount(trees) === 0} onPress={save} />
        </>
      )}

      <Section title={day === today() ? 'Entries today' : `Entries · ${fmtDay(day)}`}>
        <EntryList
          log={log}
          filter={(e) => (e.type === 'tally' || e.type === 'bagup') && e.planterId === planterId}
          describe={describe}
          onVoid={voidIt}
          emptyText="No tallies or bag-ups yet."
        />
      </Section>
    </Screen>
  );
}
