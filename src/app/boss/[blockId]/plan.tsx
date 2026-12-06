import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { today } from '../../../core/plan';
import { fmtDay, shiftDay } from '../../../ui/format';
import { chooseSheet, showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { usePins } from '../../../ui/pins';
import { usePlanDraft } from '../../../ui/hooks/usePlanDraft';
import { Segmented } from '../../../ui/Pickers';
import { LoadListPanel, PlantersPanel } from '../../../ui/plan/PlantersPanel';
import { PlanMapEditor } from '../../../ui/plan/PlanMapEditor';
import { Screen } from '../../../ui/Screen';
import { makeStyles, useColors } from '../../../ui/appearance';
import { spacing } from '../../../ui/theme';

type Tab = 'map' | 'crew' | 'load';

/** Plan editor: map (caches, pieces, hazards), crew assignments, load list. Edits go to the draft. */
export default function PlanEditor() {
  const colors = useColors();
  const styles = useStyles();
  const { blockId, tab: selectedTab, day: askedDay } = useLocalSearchParams<{ blockId: string; tab?: Tab; day?: string }>();
  const plan = usePlanDraft(blockId);
  const pins = usePins(blockId);
  const tab: Tab = selectedTab === 'crew' || selectedTab === 'load' ? selectedTab : 'map';

  // Open (or create) the draft as soon as the editor opens, for the asked day if there is one.
  useEffect(() => {
    if (plan.loading || (plan.draft && !askedDay)) return;
    plan.ensureDraft(askedDay)
      .then(() => { if (askedDay) router.setParams({ day: undefined }); })
      .catch((e) => showError('Could not start the draft', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.loading, plan.draft, askedDay]);

  const content = plan.draft?.content;
  const chooseDay = async () => {
    const currentDay = today();
    const day = await chooseSheet('Planting day', 'Which day is this draft for?', [
      { label: `Today · ${fmtDay(currentDay)}`, value: currentDay },
      { label: `Tomorrow · ${fmtDay(shiftDay(currentDay, 1))}`, value: shiftDay(currentDay, 1) },
    ]);
    if (day && day !== content?.day) {
      await plan.edit(c => ({ ...c, day })).catch(e => showError('Could not change planting day', e));
    }
  };
  // Always reachable: the note for the crew is written on the review screen.
  const reviewButton = (
    <Button
      title={plan.dirty ? `Review & publish (${plan.changes.length})` : 'Add a note for the crew'}
      variant={plan.dirty ? 'primary' : 'secondary'}
      onPress={() => router.push(`/boss/${blockId}/review`)}
    />
  );

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: plan.block?.name ?? 'Plan',
        headerRight: () => content ? (
          <Button title={fmtDay(content.day)} accessibilityLabel={`Change planting day, currently ${fmtDay(content.day)}`} size="small" variant="ghost" onPress={chooseDay} />
        ) : null, }} />
      <View style={styles.tabs}>
        <Segmented<Tab>
          value={tab}
          onChange={tab => router.setParams({ tab })}
          options={[
            { value: 'map', label: 'Map' },
            { value: 'crew', label: `Crew${content ? ` (${content.planters.length})` : ''}` },
            { value: 'load', label: 'Load list' },
          ]}
        />
      </View>
      {!plan.block || !content ? (
        <ActivityIndicator style={styles.flex} size="large" color={colors.primaryInk} />
      ) : tab === 'map' ? (
        <PlanMapEditor block={plan.block} content={content} onEdit={plan.edit} footer={reviewButton} pins={pins.mapPins} />
      ) : tab === 'crew' ? (
        <Screen footer={reviewButton}>
          <PlantersPanel blockId={blockId} content={content} onEdit={plan.edit} />
        </Screen>
      ) : (
        <Screen footer={reviewButton}>
          <LoadListPanel content={content} />
        </Screen>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1, backgroundColor: colors.bg },
  tabs: { padding: spacing.sm, backgroundColor: colors.bg },
}));
