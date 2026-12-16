import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { today } from '../../../core/plan';
import { formatCents, payrollCsv, piecesCsv, talliesCsv } from '../../../core/tally';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import type { PieceStatus } from '../../../core/types';
import { choose, confirm, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { List, ListRow } from '../../../ui/List';
import { DaySwitcher } from '../../../ui/DaySwitcher';
import { shareTextFile } from '../../../ui/files';
import { fmtCountsInline, fmtHa, fmtInt, safeFileName } from '../../../ui/format';
import { useDayData, useLogWriter } from '../../../ui/hooks/useLogWriter';
import { Screen } from '../../../ui/Screen';
import { EmptyState, Flag, InfoRow, Muted, Section } from '../../../ui/Section';
import { makeStyles } from '../../../ui/appearance';
import { spacing } from '../../../ui/theme';

const STATUS_LABEL: Record<PieceStatus, string> = { 'not-started': 'Not started', 'in-progress': 'In progress', complete: 'Complete' };

/** End of day: per-planter tallies, cache reconciliation, piece status, earnings, CSV export. */
export default function TalliesScreen() {
  const styles = useStyles();
  const { blockId, day: dayParam } = useLocalSearchParams<{ blockId: string; day?: string }>();
  const [day, setDay] = useState(dayParam || today());
  const { block, plan, planNote, summary, log, loading } = useDayData(blockId, day);
  const { add } = useLogWriter(blockId, day);
  const flow = useImportFlow();

  if (loading) return <Screen>{null}</Screen>;
  if (!block || !plan || !summary) {
    return (
      <Screen>
        <EmptyState title="Publish a plan first" message="Tallies are entered against the planters and pieces in the published plan." />
      </Screen>
    );
  }

  const setStatus = async (pieceId: string, name: string) => {
    const status = await choose<PieceStatus>(name, 'Set piece status', [
      { label: 'Not started', value: 'not-started' },
      { label: 'In progress', value: 'in-progress' },
      { label: 'Complete', value: 'complete' },
    ]);
    if (!status) return;
    try {
      await add('piece-status', { pieceId, status });
    } catch (e) {
      showError('Could not save the status', e);
    }
  };

  const exportCsv = async () => {
    const which = await choose('Export CSV', 'Which file?', [
      { label: 'Tallies (planter, piece, species)', value: 'tallies' },
      { label: 'Payroll (planter, trees, $)', value: 'payroll' },
      { label: 'Piece completion', value: 'pieces' },
    ]);
    if (!which) return;
    if (which === 'payroll' && !await confirm('Share payroll?',
      `${block.name} · ${day}\n\nThis CSV includes names, counts and earnings for ${summary.planters.length} people. Share it only with an authorized payroll recipient.`, 'Continue')) return;
    try {
      const content = which === 'tallies' ? talliesCsv(plan, log) : which === 'payroll' ? payrollCsv(summary) : piecesCsv(summary);
      await shareTextFile(`${safeFileName(block.name)}-${day}-${which}.csv`, content, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
    } catch (e) {
      showError('Could not export', e);
    }
  };

  const base = `/boss/${blockId}`;
  const tallied = summary.planters.some((p) => p.tallied.length > 0);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Tallies' }} />
      <DaySwitcher day={day} onChange={setDay} />
      {planNote ? <Muted>{planNote}</Muted> : null}

      <Card tone={tallied ? 'ok' : 'normal'}>
        <InfoRow label="Trees tallied" value={tallied ? fmtInt(summary.total) : 'Not entered'} big />
        {tallied ? <InfoRow label="Earnings" value={formatCents(summary.earningsCents)} big /> : null}
        {summary.bySpecies.length ? <Muted>{fmtCountsInline(summary.bySpecies)}</Muted> : null}
      </Card>

      <Section title="Planters">
        {summary.planters.length === 0 ? <EmptyState title="No planters in the plan" /> : null}
        {/* One line per planter: 18 planters fit on about two screens. */}
        <List>
          {summary.planters.map((p) => {
            const flags = p.flags.filter((f) => f !== 'No tally yet');
            return (
              <ListRow
                key={p.planterId}
                title={p.name}
                subtitle={p.tallied.length ? fmtCountsInline(p.tallied) : p.bagged.length ? `Bagged ${fmtCountsInline(p.bagged)} · not tallied` : 'Not entered'}
                value={p.tallied.length ? fmtInt(p.totalTallied) : undefined}
                valueDetail={p.tallied.length ? formatCents(p.earningsCents) : undefined}
                onPress={() => router.push(`${base}/tally/${p.planterId}?day=${day}`)}
              >
                {flags.length ? <View style={styles.flags}>{flags.map((f, i) => <Flag key={i} text={f} />)}</View> : null}
              </ListRow>
            );
          })}
        </List>
      </Section>

      <Section title="Caches" right={<Button title="Log drop" variant="secondary" onPress={() => router.push(`${base}/drops?day=${day}`)} />}>
        {summary.caches.map((c) => (
          <Card key={c.cacheId} title={c.name} tone={c.flags.length ? 'warning' : 'normal'}>
            <InfoRow label="Planned" value={fmtCountsInline(c.planned)} />
            <InfoRow label="Dropped" value={fmtCountsInline(c.dropped)} />
            <InfoRow label="Bagged" value={fmtCountsInline(c.bagged)} />
            <InfoRow label="Remaining" value={fmtCountsInline(c.remaining)} />
            {c.flags.map((f, i) => <Flag key={i} text={f} />)}
          </Card>
        ))}
      </Section>

      <Section title="Pieces">
        <List>
          {summary.pieces.map((p) => (
            <ListRow
              key={p.pieceId}
              title={p.name}
              subtitle={`${fmtInt(p.tallied)} trees · ${fmtHa(p.areaHa)}${p.areaHa > 0 && p.tallied > 0 ? ` · ${fmtInt(p.tallied / p.areaHa)}/ha` : ''}`}
              accessory={<Flag text={STATUS_LABEL[p.status]} tone={p.status === 'complete' ? 'ok' : 'info'} />}
              accessibilityLabel={`${p.name}, ${STATUS_LABEL[p.status]}. Set piece status`}
              onPress={() => setStatus(p.pieceId, p.name)}
            />
          ))}
        </List>
      </Section>

      <Button title="Open crew files" subtitle="Pick all the crew's files at once" size="big" variant="secondary" busy={flow.busy} onPress={flow.pickMany} />
      <Button title="Export CSV" size="big" variant="secondary" onPress={exportCsv} />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
}));
