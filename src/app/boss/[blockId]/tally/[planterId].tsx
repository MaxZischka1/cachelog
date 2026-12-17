import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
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
  const { block, plan, planNote, summary, log } = useDayData(blockId, day);
  const { add, voidIt } = useLogWriter(blockId, day);
  const [pieceId, setPieceId] = useState<ID | undefined>();
  const [trees, setTrees] = useState<SpeciesCount[]>([]);
  const [busy, setBusy] = useState(false);
  /** What was just saved; the form stays out of the way until the boss asks for another entry. */
  const [saved, setSaved] = useState<string | undefined>();

  const planter = plan?.planters.find((p) => p.id === planterId);
  const pd = summary?.planters.find((p) => p.planterId === planterId);
  const species = useMemo(() => speciesFromBlock(block, plan), [block, plan]);

  // Defaults: assigned piece, and today's bag-ups when nothing is tallied yet (the boss checks
  // and saves). Without bag-ups, the species the planter bagged, the prescription or the block uses.
  useEffect(() => {
    if (!plan || !summary || pieceId) return;
    const a = assignmentFor(plan, planterId);
    setPieceId(a?.pieceId ?? plan.pieces[0]?.id);
    if (pd?.bagged.length && !pd.tallied.length) return setTrees(pd.bagged.map((t) => ({ ...t })));
    const rx = plan.pieces.find((p) => p.id === a?.pieceId)?.prescription?.species;
    const bagged = pd?.bagged.map((t) => t.species);
    setTrees((bagged?.length ? bagged : rx?.length ? rx : species.slice(0, 1)).map((s) => ({ species: s, count: 0 })));
  }, [plan, summary, pd, planterId, pieceId, species]);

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
          {pd.tallied.length ? <InfoRow label="Earnings" value={formatCents(pd.earningsCents)} /> : null}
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
            {pd?.bagged.length && !pd.tallied.length ? <Muted>Filled in from today’s bag-ups. Check the count, then save.</Muted> : null}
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
