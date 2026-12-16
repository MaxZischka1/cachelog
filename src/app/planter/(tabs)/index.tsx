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
  const previous = history.data?.filter(({ version: v }) =>
    v.content.day < day || v.blockId !== d.blockId || v.version !== d.latest?.version);
  const assignment = [d.piece?.name, d.cache?.name].filter(Boolean).join(' · ');

  return (
    <TabContent>
      <HistoryHeader title="Plans" blockId={d.blockId} />
      <Screen style={styles.content}>
        {d.loading ? <ActivityIndicator /> : <>
          <View style={styles.hero}>
            <Ridgeline height={112} />
            <View style={styles.panel}>
              <Text style={styles.date}>TODAY  ·  {fmtDay(day).toUpperCase()}</Text>
              <Text style={styles.title}>{d.block && d.plan ? d.block.name : d.unmatched ? 'Updated plan needed' : 'Your first plan'}</Text>
              {d.plan ? <>
                {d.plan.day !== day && <Text style={styles.warning}>Plan for {fmtDay(d.plan.day)}, {d.plan.day.slice(0, 4)}</Text>}
                {assignment ? <Text style={styles.detail}>{assignment}</Text> : null}
                {data && <View style={styles.counts}>
                  <Text style={styles.count}>{fmtInt(data.trees)} trees today</Text>
                  <Text style={styles.detail}>{data.yesterday === null ? 'No log yesterday' : `${fmtInt(data.yesterday)} yesterday`}</Text>
                </View>}
                <Pressable accessibilityRole="button" onPress={() => router.navigate('/planter/log')}
                  style={({ pressed }) => [styles.start, pressed && styles.pressed]}>
                  <Ionicons name="play" size={22} color={colors.primaryText} />
                  <Text style={styles.action}>Start planting</Text>
                </Pressable>
              </> : <>
                <Text style={styles.detail}>{d.unmatched ? PLAN_FOR_OTHER_ACCOUNT : 'Open the plan file from your crew boss to see your piece, cache and map.'}</Text>
                <Button title="Open plan file" busy={flow.busy} onPress={flow.pick} />
              </>}
            </View>
          </View>
          {d.plan && <List>
            <ListRow icon="document-text-outline" title="View plan" subtitle={`${fmtDay(d.plan.day)} · v${d.latest?.version}`} onPress={() => router.push('/planter/plan')} />
            <ListRow icon="folder-open-outline" title="Open plan file" onPress={flow.pick} disabled={flow.busy} />
          </List>}
        </>}
        <Section title="Previous plans">
          {history.error ? <Button title="Retry" subtitle={history.error} onPress={history.reload} /> :
            history.loading ? <ActivityIndicator /> : previous?.length ? <>
              <List>{previous.slice(0, limit).map(p =>
                <ListRow key={JSON.stringify([p.version.blockId, p.version.version])} title={p.name}
                  subtitle={`${fmtDay(p.version.content.day)}, ${p.version.content.day.slice(0, 4)} · v${p.version.version}`}
                  icon="time-outline" onPress={() => select(p)} />
              )}</List>
              {previous.length > limit && <Button variant="secondary" title="Show more plans" onPress={() => setLimit(limit + 8)} />}
              <Muted>Saved on this device. Opening a previous plan keeps your current assignment.</Muted>
            </> : <Muted>Past plans and earlier versions will appear here on this device.</Muted>}
        </Section>
      </Screen>
      {selected && <Sheet visible title="Saved plan" onClose={() => select(undefined)}><PlanSnapshot plan={selected} /></Sheet>}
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
