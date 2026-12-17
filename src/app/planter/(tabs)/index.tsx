import { BackupReminder } from '../../../ui/BackupReminder';
import { SyncStatus } from '../../../ui/CloudSync';
import { showError } from '../../../ui/alerts';
import { PLAN_FOR_OTHER_ACCOUNT } from '../../../core/planterAccess';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { today } from '../../../core/plan';
import { makeStyles, useColors } from '../../../ui/appearance';
import { Button } from '../../../ui/Button';
import { fmtDay, fmtInt } from '../../../ui/format';
import { useImportFlow } from '../../../ui/hooks/useImportFlow';
import { useMyDay } from '../../../ui/hooks/useMyDay';
import { usePlanterData } from '../../../ui/hooks/usePlanter';
import { List, ListRow } from '../../../ui/List';
import { savedPlans, type SavedPlan } from '../../../ui/planter/history';
import { HistoryHeader } from '../../../ui/planter/HistoryHeader';
import { PlanSnapshot } from '../../../ui/planter/PlanSnapshot';
import { TabContent } from '../../../ui/planter/TabContent';
import { Ridgeline } from '../../../ui/Ridgeline';
import { Screen } from '../../../ui/Screen';
import { Muted, Section } from '../../../ui/Section';
import { Sheet } from '../../../ui/Sheet';
import { useStoreQuery } from '../../../ui/store';
import { radii, spacing, tabular, typo } from '../../../ui/theme';

export default function Plans() {
  const styles = useStyles();
  const colors = useColors();
  const d = usePlanterData();
  const flow = useImportFlow();
  const history = useStoreQuery(savedPlans, [], { ignoreLog: true });
  const [selected, select] = useState<SavedPlan>();
  const [limit, setLimit] = useState(8);
  const day = today();
  const { data } = useMyDay(d.planter?.id);
  const saved = history.data ?? [];
  const future = saved.filter(p => p.version.content.day > day)
    .sort((a, b) => a.version.content.day.localeCompare(b.version.content.day) || b.version.version - a.version.version);
  const blocks = new Map<string, SavedPlan>();
  for (const plan of saved) {
    const v = plan.version;
    if (v.content.day > day || v.blockId === d.blockId) continue;
    const before = blocks.get(v.blockId)?.version;
    if (!before || v.content.day > before.content.day || (v.content.day === before.content.day && v.version > before.version)) {
      blocks.set(v.blockId, plan);
    }
  }
  const previous = saved.filter(({ version: v }) => v.content.day < day ||
    (v.content.day === day && v.version !== (v.blockId === d.blockId ? d.latest?.version : blocks.get(v.blockId)?.version)));
  const assignment = [d.piece?.name, d.cache?.name].filter(Boolean).join(' · ');

  return (
    <TabContent>
      <HistoryHeader title="Today" blockId={d.blockId} />
      <Screen style={styles.content}>
        <SyncStatus />
        {d.loading ? <ActivityIndicator /> : <>
          <View style={styles.hero}>
            <Ridgeline height={112} />
            <View style={styles.panel}>
              <Text style={styles.date}>TODAY  ·  {fmtDay(day).toUpperCase()}</Text>
              <Text style={styles.title}>{d.block && d.plan ? d.block.name : d.unmatched ? 'Updated plan needed' : future.length ? 'Next shift saved' : 'Waiting for a plan'}</Text>
              {d.plan ? <>
                {d.plan.day !== day && <Text style={styles.warning}>Plan for {fmtDay(d.plan.day)}, {d.plan.day.slice(0, 4)}</Text>}
                {assignment ? <Text style={styles.detail}>{assignment}</Text> : null}
                {data && <View style={styles.counts}>
                  <Text style={styles.count}>{fmtInt(data.trees)} trees today</Text>
                  {/* Nothing to compare with on day one, so say nothing. */}
                  {data.yesterday === null ? null : <Text style={styles.detail}>{`${fmtInt(data.yesterday)} yesterday`}</Text>}
                </View>}
                <Pressable accessibilityRole="button" onPress={() => router.navigate('/planter/log')}
                  style={({ pressed }) => [styles.start, pressed && styles.pressed]}>
                  <Ionicons name="play" size={22} color={colors.primaryText} />
                  <Text style={styles.action}>Start planting</Text>
                </Pressable>
              </> : <>
                <Text style={styles.detail}>{d.unmatched ? PLAN_FOR_OTHER_ACCOUNT : future.length ? 'Preview your upcoming plans below. Planting opens on the day of the shift.' : 'Plans from your crew boss download automatically when connected. You can also open a shared file.'}</Text>
                <Button title="Open plan file" busy={flow.busy} onPress={flow.pick} />
              </>}
            </View>
          </View>
          {d.plan && <List>
            <ListRow icon="document-text-outline" title="View plan" subtitle={`${fmtDay(d.plan.day)} · v${d.latest?.version}`} onPress={() => router.push('/planter/plan')} />
            <ListRow icon="folder-open-outline" title="Open plan file" onPress={flow.pick} disabled={flow.busy} />
          </List>}
        </>}
        <BackupReminder />
        {blocks.size > 0 && <Section title="Switch block">
          <List>{[...blocks.values()].map(p =>
            <ListRow key={p.version.blockId} title={p.name} icon="swap-horizontal-outline"
              subtitle={`${p.version.content.day === day ? 'Today' : 'Last plan · ' + fmtDay(p.version.content.day)} · v${p.version.version}`}
              onPress={() => d.update({ activeBlockId: p.version.blockId }).catch(e => showError('Could not switch block', e))} />
          )}</List>
        </Section>}
        {future.length > 0 && <Section title="Upcoming plans">
          <List>{future.map(p =>
            <ListRow key={JSON.stringify([p.version.blockId, p.version.version])} title={p.name}
              subtitle={`${fmtDay(p.version.content.day)} · v${p.version.version} · Preview`}
              icon="calendar-outline" onPress={() => select(p)} />
          )}</List>
          <Muted>Saved for offline use. Previewing a shift keeps today’s assignment active.</Muted>
        </Section>}
        {/* Hidden until there is a past plan: an empty history on day one is only noise. */}
        {history.error || previous?.length ? <Section title="Previous plans">
          {history.error ? <Button title="Retry" subtitle={history.error} onPress={history.reload} /> :
            previous?.length ? <>
              <List>{previous.slice(0, limit).map(p =>
                <ListRow key={JSON.stringify([p.version.blockId, p.version.version])} title={p.name}
                  subtitle={`${fmtDay(p.version.content.day)}, ${p.version.content.day.slice(0, 4)} · v${p.version.version}`}
                  icon="time-outline" onPress={() => select(p)} />
              )}</List>
              {previous.length > limit && <Button variant="secondary" title="Show more plans" onPress={() => setLimit(limit + 8)} />}
              <Muted>Saved on this device. Opening a previous plan keeps your current assignment.</Muted>
            </> : null}
        </Section> : null}
      </Screen>
      {selected && <Sheet visible title={selected.version.content.day > day ? 'Upcoming plan' : 'Saved plan'} onClose={() => select(undefined)}><PlanSnapshot plan={selected} /></Sheet>}
    </TabContent>
  );
}

const useStyles = makeStyles(c => ({
  content: { maxWidth: 700, width: '100%', alignSelf: 'center' },
  hero: { overflow: 'hidden', borderRadius: radii.card, backgroundColor: '#10362F' },
  panel: { padding: spacing.lg, gap: spacing.sm },
  date: { ...typo.caption, color: '#C5E6D7', letterSpacing: 1 },
  title: { ...typo.display, color: '#FFFFFF' },
  detail: { ...typo.body, color: '#D4E7E1' },
  warning: { ...typo.label, color: '#FFD399' },
  counts: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  count: { ...typo.headline, ...tabular, color: '#FFFFFF' },
  start: { marginTop: spacing.sm, flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', alignItems: 'center', borderRadius: radii.control, minHeight: 60, backgroundColor: c.primary },
  action: { ...typo.headline, color: c.primaryText },
  pressed: { opacity: 0.75 },
}));
