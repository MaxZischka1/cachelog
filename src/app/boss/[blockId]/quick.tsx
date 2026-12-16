import { deliveryNotice } from '../../../ui/hooks/usePlanDraft';
import { useAccount } from '../../../ui/accountContext';
import { reconcileCrew, requireVerifiedCrew } from '../../../ui/plan/crewEdits';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { diffPlans, quickPublish } from '../../../core/plan';
import type { PlanContent, PlanVersion } from '../../../core/types';
import { showError } from '../../../ui/alerts';
import { Button } from '../../../ui/Button';
import { TextField } from '../../../ui/NumberField';
import { Segmented } from '../../../ui/Pickers';
import { PlantersPanel } from '../../../ui/plan/PlantersPanel';
import { PlanMapEditor } from '../../../ui/plan/PlanMapEditor';
import { Screen } from '../../../ui/Screen';
import { Sheet } from '../../../ui/Sheet';
import { useBlock, useBump, useDraft, useLatestVersion, useSettings, useStore } from '../../../ui/store';
import { withProgress } from '../../../ui/taskProgress';
import { makeStyles, useColors } from '../../../ui/appearance';
import { font, spacing } from '../../../ui/theme';

type Tab = 'map' | 'crew';

/**
 * Mid-day change while another day is drafted: edit the published plan directly, then publish.
 * The working copy lives only in this screen until published.
 */
export default function QuickChange() {
  const { members } = useAccount();
  const colors = useColors();
  const styles = useStyles();
  const { blockId } = useLocalSearchParams<{ blockId: string }>();
  const store = useStore();
  const bump = useBump();
  const { settings } = useSettings();
  const { data: block } = useBlock(blockId);
  const { data: published } = useLatestVersion(blockId);
  const { data: draft } = useDraft(blockId);
  const [editState, setEditState] = useState<{ base: PlanVersion; content: PlanContent }>();
  const latest = editState?.base ?? published;
  const working = editState?.content ?? latest?.content;
  const [tab, setTab] = useState<Tab>('map');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const changes = useMemo(() => (latest && working ? diffPlans(latest.content, working) : []), [latest, working]);
  // Freeze the published version at the first edit. A newer import must trigger the conflict check.
  const edit = async (fn: (c: PlanContent) => PlanContent) => {
    if (latest) setEditState(prev => ({ base: prev?.base ?? latest, content: fn(prev?.content ?? latest.content) }));
  };

  const doPublish = async () => {
    if (!latest || !working) return;
    setBusy(true);
    try {
      await withProgress('Publishing the change…', async () => {
        const current = await store.getLatestVersion(blockId);
        if (!current || current.version !== latest.version) {
          throw new Error(`v${current?.version} was published while you were editing. Close this screen and make the change again.`);
        }
        requireVerifiedCrew(working, members);
        const made = quickPublish(latest, () => working, settings?.userName ?? 'Crew boss', message.trim() || changes.map((c) => c.text).join('; '));
        await store.addVersion(made, made.content.planters.length > 0);
      });
      bump();
      setConfirmOpen(false);
      router.dismissTo(`/boss/${blockId}`);
      router.push({ pathname: '/boss/[blockId]/share', params: { blockId } });
    } catch (e) {
      showError('Could not publish', e);
    } finally {
      setBusy(false);
    }
  };

  if (!block || !latest || !working) {
    return <ActivityIndicator style={styles.flex} size="large" color={colors.primaryInk} />;
  }

  const staleCrew = reconcileCrew(working, members) !== working;
  const footer = staleCrew ? (
    <Button title="Review crew before publishing" disabled={tab === 'crew'} onPress={() => setTab('crew')} />
  ) : (
    <Button
      title={changes.length ? `Publish change (${changes.length})` : 'Make one change'}
      disabled={changes.length === 0}
      onPress={() => setConfirmOpen(true)}
    />
  );

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: `Quick change · v${latest.version}` }} />
      <View style={styles.tabs}>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'map', label: 'Map' },
            { value: 'crew', label: 'Crew' },
          ]}
        />
      </View>
      {tab === 'map' ? (
        <PlanMapEditor block={block} content={working} onEdit={edit} footer={footer} banner={draft ? 'This changes the published plan. Your draft is kept and moves onto the new version.' : undefined} />
      ) : (
        <Screen footer={footer}>
          <PlantersPanel content={working} onEdit={edit} />
        </Screen>
      )}

      <Sheet
        visible={confirmOpen}
        title={`Publish v${latest.version + 1}?`}
        onClose={() => setConfirmOpen(false)}
        actions={<Button title={working.planters.length ? 'Publish and send' : 'Publish on device'} size="big" busy={busy} onPress={doPublish} />}
      >
        <Text style={styles.notice}>{deliveryNotice(working)}</Text>
        {changes.map((c, i) => (
          <Text key={i} style={styles.change}>
            • {c.text}
          </Text>
        ))}
        <TextField label="Message (optional)" value={message} onChangeText={setMessage} placeholder="Defaults to the change list" />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1, backgroundColor: colors.bg },
  tabs: { padding: spacing.sm },
  notice: { fontSize: font.body, color: colors.textMuted },
  change: { fontSize: font.large, fontWeight: '700', color: colors.text },
}));
