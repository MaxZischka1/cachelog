import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { today } from '../../../core/plan';
import { Button } from '../../../ui/Button';
import { Segmented } from '../../../ui/Pickers';
import { spacing } from '../../../ui/theme';
import { StatsBody } from '../totals';
import { fmtCountsInline, fmtDay, fmtInt, fmtTime } from '../../../ui/format';
import { List, ListRow } from '../../../ui/List';
import { historyDays, savedPlans } from '../../../ui/planter/history';
import { HistoryHeader } from '../../../ui/planter/HistoryHeader';
import { PlanSnapshot } from '../../../ui/planter/PlanSnapshot';
import { TabContent } from '../../../ui/planter/TabContent';
import { Screen } from '../../../ui/Screen';
import { EmptyState, Muted, Section } from '../../../ui/Section';
import { Sheet } from '../../../ui/Sheet';
import { useSettings, useStoreQuery } from '../../../ui/store';

type HistoryView = 'totals' | 'days';

/** One History tab: season and today's totals, and each planting day. Both answer "what have I planted?". */
export default function History() {
  const { settings } = useSettings();
  const [view, setView] = useState<HistoryView>('totals');
  return (
    <TabContent>
      <HistoryHeader title="History" blockId={settings?.activeBlockId} />
      <View style={{ width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <Segmented options={[{ value: 'totals', label: 'Totals' }, { value: 'days', label: 'Days' }]} value={view} onChange={setView} />
      </View>
      {view === 'totals' ? <StatsBody /> : <DayList />}
    </TabContent>
  );
}

function DayList() {
  const { settings } = useSettings();
  const planterId = settings?.planterId;
  const day = today();
  const [selected, select] = useState<string>();
  const [limit, setLimit] = useState(20);
  const { data, loading, error, reload } = useStoreQuery(async s => {
    const blocks = await s.listBlocks();
    const logs = await Promise.all(blocks.map(b => s.listLog(b.id)));
    return {
      days: historyDays(await savedPlans(s), logs.flat(), planterId, day),
      names: new Map(blocks.map(b => [b.id, b.name])),
    };
  }, [planterId, day]);
  const current = data?.days.find(d => d.day === selected);
  return (
    <>
      <Screen style={{ maxWidth: 700, width: '100%', alignSelf: 'center' }}>
        {error ? <Button title="Retry" subtitle={error} onPress={reload} /> : loading ? <ActivityIndicator /> :
          data?.days.length ? <>
            <Section title="Planting days">
              <List>{data.days.slice(0, limit).map(d => {
                const blocks = new Set([...d.plans.map(p => p.name), ...d.entries.map(e => data.names.get(e.blockId))]);
                const hasBags = d.entries.some(e => e.type === 'bagup');
                return <ListRow key={d.day} title={d.day === day ? 'Today' : `${fmtDay(d.day)}, ${d.day.slice(0, 4)}`}
                  subtitle={[...blocks].join(' · ')} onPress={() => select(d.day)}
                  value={hasBags ? fmtInt(d.bagged) : d.entries.length ? fmtInt(d.tallied) : 'Plan only'}
                  valueDetail={hasBags ? 'bagged' : d.entries.length ? 'tallied' : undefined} />;
              })}</List>
              {data.days.length > limit && <Button variant="secondary" title="Show more days" onPress={() => setLimit(limit + 20)} />}
            </Section>
            <Muted>Plans and personal records saved on this device.</Muted>
          </> : <EmptyState icon="calendar-outline" title="No days yet" message="Open a plan or log trees to build your daily history." />}
      </Screen>
      {current && <Sheet visible title={fmtDay(current.day)} onClose={() => select(undefined)}>
        {current.entries.length ? <Section title="Tree counts">
          <List readOnly>
            {current.entries.some(e => e.type === 'bagup') && <ListRow title="Bagged" value={fmtInt(current.bagged)} />}
            {current.entries.some(e => e.type === 'tally') && <ListRow title="Tallied" value={fmtInt(current.tallied)} />}
          </List>
          <List readOnly>{[...current.entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(e =>
            <ListRow key={e.id} title={fmtCountsInline(e.trees)} subtitle={`${e.type === 'bagup' ? 'Bag-up' : 'Tally'} · ${data?.names.get(e.blockId)}`} value={fmtTime(e.createdAt)} />
          )}</List>
        </Section> : <Muted>No tree counts recorded for this day.</Muted>}
        {current.plans.map(p => <PlanSnapshot key={JSON.stringify([p.version.blockId, p.version.version])} plan={p} />)}
      </Sheet>}
    </>
  );
}
