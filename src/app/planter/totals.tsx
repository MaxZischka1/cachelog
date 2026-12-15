import { router, Stack } from 'expo-router';
import React, { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { makeStyles } from '../../ui/appearance';
import { font, radii, spacing, tabular, typo } from '../../ui/theme';
import { today } from '../../core/plan';
import { activeEntries, formatCents, tallyPricesCents } from '../../core/tally';
import { Button } from '../../ui/Button';
import { useSendUpdates } from '../../ui/hooks/useSendUpdates';
import type { Block, DayString, ID, LogEntry, SpeciesCount } from '../../core/types';
import { Card } from '../../ui/Card';
import { earningsFor, fmtCountsInline, fmtDay, fmtInt, sumCounts } from '../../ui/format';
import { usePlanterData } from '../../ui/hooks/usePlanter';
import { Screen } from '../../ui/Screen';
import { EmptyState, InfoRow, Muted, Section } from '../../ui/Section';
import { useStoreQuery } from '../../ui/store';

interface Totals {
  trees: SpeciesCount[];
  count: number;
  cents: number;
}

function totalsFor(entries: LogEntry[], planterId: ID, type: 'bagup' | 'tally', blocks: Map<ID, Block>): Totals {
  const mine = entries.filter((e) => e.type === type && e.planterId === planterId) as Extract<LogEntry, { type: 'bagup' | 'tally' }>[];
  let cents = 0;
  for (const e of mine) {
    const b = blocks.get(e.blockId);
    if (b) cents += earningsFor(e.trees, e.type === 'tally' ? { ...b, pricesCents: tallyPricesCents(e, b) } : b);
  }
  const trees = sumCounts(mine.map((e) => e.trees));
  return { trees, count: trees.reduce((s, t) => s + t.count, 0), cents };
}

/** My day and season: bagged (from this phone's bag-ups) and tallied (if the crew boss's tallies are on this phone). */
export default function PlanterTotals() {
  return <><Stack.Screen options={{ title: 'My totals' }} /><StatsBody /></>;
}

export function StatsBody() {
  const styles = useStyles();
  const d = usePlanterData();
  const planterId = d.planter?.id;
  const day = today();
  const updates = useSendUpdates(d.blockId);

  // Season = every block on this phone.
  const { data, error, reload } = useStoreQuery(async (s) => {
    const blocks = await s.listBlocks();
    const logs = await Promise.all(blocks.map((b) => s.listLog(b.id)));
    return { blocks: new Map(blocks.map((b) => [b.id, b] as const)), log: logs.flat() };
  }, []);

  const t = useMemo(() => {
    if (!data || !planterId) return null;
    // Apply corrections before filtering by day. A void can arrive after the original shift.
    const active = activeEntries(data.log);
    const todayLog = active.filter((e) => e.day === day);
    const days = new Set<DayString>();
    const byDay = new Map<DayString, number>();
    for (const e of active) {
      if ((e.type !== 'bagup' && e.type !== 'tally') || e.planterId !== planterId) continue;
      days.add(e.day);
      if (e.type === 'bagup') {
        const count = e.trees.reduce((total, species) => total + species.count, 0);
        byDay.set(e.day, (byDay.get(e.day) ?? 0) + count);
      }
    }
    const recent = [...byDay].sort(([a], [b]) => b.localeCompare(a)).slice(0, 7);
    return {
      dayBag: totalsFor(todayLog, planterId, 'bagup', data.blocks),
      dayTally: totalsFor(todayLog, planterId, 'tally', data.blocks),
      seasonBag: totalsFor(active, planterId, 'bagup', data.blocks),
      seasonTally: totalsFor(active, planterId, 'tally', data.blocks),
      days: days.size,
      recent,
      peak: Math.max(1, ...recent.map(([, count]) => count)),
    };
  }, [data, planterId, day]);

  if (error) return (
    <Screen>
      <EmptyState title="Could not load totals" message={error}>
        <Button title="Try again" onPress={reload} />
      </EmptyState>
    </Screen>
  );
  if (d.loading || !data) return <Screen><ActivityIndicator accessibilityLabel="Loading totals" /></Screen>;
  if (!d.plan) {
    return (
      <Screen>
        <EmptyState icon="stats-chart-outline" title="Your season starts here" message="Open your plan and log trees to track daily counts and estimated earnings.">
          <Button title="Go to Plans" onPress={() => router.navigate('/planter')} />
        </EmptyState>
      </Screen>
    );
  }
  if (!d.planter) {
    return (
      <Screen>
        <EmptyState title="Pick your name first" message="Totals are for one planter.">
          <Button title="Pick your name" size="big" onPress={() => router.push('/planter/who')} />
        </EmptyState>
      </Screen>
    );
  }
  if (!t) return <Screen>{null}</Screen>;

  const avg = t.days > 0 ? Math.round(t.seasonBag.count / t.days) : 0;

  return (
    <Screen style={{ maxWidth: 700, width: '100%', alignSelf: 'center' }}>
      <Section title="Season" right={<Text style={styles.scope}>On this phone</Text>}>
        <Card>
          <Text style={styles.total}>{fmtInt(t.seasonBag.count)} <Text style={styles.unit}>trees bagged</Text></Text>
          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.label}>Est. earnings</Text>
              <Text style={styles.value}>{formatCents(t.seasonBag.cents)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.label}>Days logged</Text>
              <Text style={styles.value}>{t.days}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.label}>Avg. per day</Text>
              <Text style={styles.value}>{t.days ? fmtInt(avg) : '—'}</Text>
            </View>
          </View>
          {t.seasonTally.trees.length ? <InfoRow label="Tallied" value={`${fmtInt(t.seasonTally.count)} · ${formatCents(t.seasonTally.cents)}`} /> : null}
        </Card>
      </Section>
      <Section title={`Today · ${fmtDay(day)}`}>
        <Card>
          <InfoRow label="Trees bagged" value={fmtInt(t.dayBag.count)} big />
          {t.dayBag.trees.length ? <Muted>{fmtCountsInline(t.dayBag.trees)}</Muted> : null}
          <InfoRow label="Est. earnings" value={formatCents(t.dayBag.cents)} />
          {t.dayTally.trees.length ? <InfoRow label="Tallied" value={`${fmtInt(t.dayTally.count)} · ${formatCents(t.dayTally.cents)}`} /> : null}
        </Card>
        <Button title="Send my day" subtitle={d.block?.name} size="big" busy={updates.sending} onPress={updates.send} />
        <Muted>Share the file for this block with your crew boss. Sending it twice is safe.</Muted>
      </Section>
      {t.recent.length > 1 ? (
        <Section title="Recent bag-ups" right={<Text style={styles.scope}>Trees per day</Text>}>
          <Card>
            {t.recent.map(([date, count]) => (
              <View key={date} style={styles.row} accessible accessibilityLabel={`${fmtDay(date)}, ${fmtInt(count)} trees`}>
                <Text style={styles.date}>{date === day ? 'Today' : fmtDay(date)}</Text>
                <View style={styles.track}>
                  <View style={[styles.bar, { width: `${100 * count / t.peak}%` }]} />
                </View>
                <Text style={styles.count}>{fmtInt(count)}</Text>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
      <Muted>Estimates use your bag-ups and block prices. Pay depends on your crew boss’s tallies. Totals include every block on this phone for this planter.</Muted>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  total: { ...tabular, color: colors.text, fontSize: font.huge, fontWeight: '800', letterSpacing: -1 },
  unit: { ...typo.label, color: colors.textMuted, letterSpacing: 0 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, borderTopWidth: 1, borderColor: colors.separator, paddingTop: spacing.md },
  stat: { flexBasis: 84, flexGrow: 1, gap: spacing.xs },
  label: { ...typo.caption, color: colors.textMuted },
  value: { ...typo.headline, ...tabular, color: colors.text },
  scope: { ...typo.subhead, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 30 },
  date: { ...typo.subhead, color: colors.text, width: '36%' },
  track: { flex: 1, height: 10, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised },
  bar: { height: 10, borderRadius: radii.pill, backgroundColor: colors.primaryInk },
  count: { ...typo.label, ...tabular, color: colors.text, minWidth: 54, textAlign: 'right' },
}));
