import { SyncStatus } from '../../ui/CloudSync';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { Block } from '../../core/types';
import { Button } from '../../ui/Button';
import { List, ListRow } from '../../ui/List';
import { TextField } from '../../ui/NumberField';
import { PhotoHero } from '../../ui/PhotoHero';
import { Screen } from '../../ui/Screen';
import { attempt } from '../../ui/alerts';
import { makeStyles, useColors } from '../../ui/appearance';
import { useImportFlow } from '../../ui/hooks/useImportFlow';
import { HistoryHeader } from '../../ui/planter/HistoryHeader';
import { useBlocks, useLatestVersion, useSettings } from '../../ui/store';
import { radii, spacing, typo } from '../../ui/theme';
import { hasEmergencyInfo } from '../../ui/safety';

function details(b: Block) {
  const prices = Object.entries(b.pricesCents).map(([species, cents]) => `${species} ${cents}¢`).join('  ·  ');
  return [b.contract && `Contract ${b.contract}`, b.licensee, prices || 'No prices set'].filter(Boolean).join('  ·  ');
}

/** The last block stays one tap away. Search includes contracts and licensees as well as block names. */
export default function BossHome() {
  const colors = useColors();
  const styles = useStyles();
  const { data: blocks, loading } = useBlocks();
  const { settings, update } = useSettings();
  const flow = useImportFlow();
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const active = blocks?.find((b) => b.id === settings?.activeBlockId);
  const { data: latest } = useLatestVersion(active?.id);
  const remaining = (blocks ?? []).filter((b) => term
    ? [b.name, b.contract, b.licensee].some((field) => field?.toLowerCase().includes(term))
    : b !== active);

  const open = (id: string) => attempt('Could not open the block', async () => {
    await update({ activeBlockId: id });
    router.push(`/boss/${id}`);
  });

  const emergencyBlock = active?.id ?? (blocks?.length === 1 ? blocks[0].id : undefined);
  // A red alarm over an empty account frightens more than it helps: show it once a block has details.
  const emergencyReady = (blocks ?? []).some((b) => b.id === emergencyBlock && hasEmergencyInfo(b.emergency));
  const empty = !blocks?.length;

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ headerShown: false, title: 'Blocks' }} />
      <HistoryHeader title="Blocks" blockId={emergencyBlock} showEmergency={emergencyReady} />
      <Screen style={styles.content}>
        <SyncStatus />
        {loading && !blocks ? <ActivityIndicator color={colors.primaryInk} /> : empty ? (
          <View style={styles.welcome}>
            <PhotoHero height={200}>
              <Text style={styles.heroEyebrow}>Welcome to Flagline</Text>
              <Text accessibilityRole="header" style={styles.heroTitle}>Set up your first block</Text>
            </PhotoHero>
            <View style={styles.intro}>
              <Text style={styles.body}>Import a map or a shared plan. Then draw the pieces, drop caches, assign the crew and send. You can also start with a name and add prices and a map later.</Text>
            </View>
          </View>
        ) : null}
        {active && !term ? (
          <View style={styles.panel}>
            <Pressable accessibilityRole="button" accessibilityHint="Open this block"
              onPress={() => open(active.id)} style={({ pressed }) => [styles.resume, pressed && styles.pressed]}>
              <View style={styles.copy}>
                <Text style={styles.tag}>LAST OPENED</Text>
                <Text style={styles.name}>{active.name}</Text>
                <Text style={styles.body}>{details(active)}</Text>
              </View>
              <Ionicons name="arrow-forward-circle" color={colors.text} size={36} />
            </Pressable>
            <View style={styles.links}>
              <Button title="Map layers" variant="ghost" style={styles.link} onPress={() => router.push(`/boss/${active.id}/layers`)} />
              <View style={styles.divider} />
              {latest ? <Button title="Tallies" variant="ghost" style={styles.link} onPress={() => router.push(`/boss/${active.id}/tallies`)} />
                : <Button title="Plan" variant="ghost" style={styles.link} onPress={() => router.push(`/boss/${active.id}/plan`)} />}
            </View>
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button title="Open a map or file" subtitle={empty ? 'GeoPDF, photo, plan or crew file' : undefined}
            variant={empty ? 'primary' : 'secondary'} busy={flow.busy} onPress={flow.pick} />
          <Button title="New blank block" variant="ghost" onPress={() => router.push('/boss/block-form')} />
        </View>
        {blocks && (blocks.length > 4 || query) ? (
          <TextField accessibilityLabel="Search blocks" placeholder="Block, contract or licensee" value={query}
            onChangeText={setQuery} autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
        ) : null}
        {remaining.length > 0 ? (
          <View style={styles.results}>
            <Text style={styles.heading} accessibilityRole="header">{term ? 'Results' : active ? 'Other blocks' : 'All blocks'} · {remaining.length}</Text>
            <List>
              {remaining.map((b) => (
                <ListRow key={b.id} icon="map-outline" title={b.name} subtitle={details(b)} onPress={() => open(b.id)} />
              ))}
            </List>
          </View>
        ) : term ? (
          <View style={styles.results}>
            <Text style={styles.body}>No blocks match this search.</Text>
            <Button title="Clear search" variant="secondary" onPress={() => setQuery('')} />
          </View>
        ) : null}
      </Screen>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { maxWidth: 680, width: '100%', alignSelf: 'center', paddingTop: spacing.sm },
  welcome: { borderRadius: radii.card, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight },
  intro: { padding: spacing.lg, gap: spacing.sm },
  name: { ...typo.display, color: colors.text },
  body: { ...typo.body, color: colors.textMuted, lineHeight: 23 },
  actions: { gap: spacing.xs },
  panel: { borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  resume: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  links: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.separator },
  link: { flex: 1, paddingHorizontal: spacing.xs },
  divider: { width: 1, height: 28, backgroundColor: colors.separator },
  copy: { flex: 1, gap: spacing.xs },
  tag: { ...typo.eyebrow, color: colors.textMuted },
  heroEyebrow: { ...typo.eyebrow, color: colors.bandMuted },
  heroTitle: { ...typo.display, color: colors.bandText },
  heading: { ...typo.headline, color: colors.text },
  results: { gap: spacing.sm },
  pressed: { backgroundColor: colors.surfaceRaised },
}));
