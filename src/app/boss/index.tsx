import { router, Stack } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../ui/Button';
import { useImportFlow } from '../../ui/hooks/useImportFlow';
import { Card } from '../../ui/Card';
import { Screen } from '../../ui/Screen';
import { EmptyState, Muted } from '../../ui/Section';
import { useBlocks, useSettings } from '../../ui/store';
import { makeStyles } from '../../ui/appearance';
import { font, spacing, touch } from '../../ui/theme';

/** Crew boss home: blocks list. */
export default function BossHome() {
  const styles = useStyles();
  const { data: blocks, loading } = useBlocks();
  const { settings, update } = useSettings();
  const flow = useImportFlow();

  const open = async (id: string) => {
    await update({ activeBlockId: id });
    router.push(`/boss/${id}`);
  };

  const emergencyBlock = settings?.activeBlockId ?? (blocks?.length === 1 ? blocks[0].id : undefined);

  return (
    <Screen footer={<Button title="Emergency" variant="danger" onPress={() => router.push(emergencyBlock ? `/emergency?blockId=${emergencyBlock}` : '/emergency')} />}>
      <Stack.Screen
        options={{
          title: 'Blocks',
          headerRight: () => <Button title="Settings" variant="ghost" size="small" style={styles.headerButton} onPress={() => router.push('/settings')} />,
        }}
      />
      {!loading && blocks && blocks.length === 0 ? (
        <EmptyState icon="map-outline" title="No blocks yet" message="Create the block you're planting: name, prices and emergency info." />
      ) : null}
      {(blocks ?? []).map((b) => {
        const last = b.id === settings?.activeBlockId;
        return (
          <Card key={b.id} onPress={() => open(b.id)} chevron>
            <Text style={styles.name}>{b.name}</Text>
            {last || b.contract || b.licensee ? (
              <View style={styles.meta}>
                {last ? <Muted>Last opened</Muted> : null}
                {b.contract ? <Muted>Contract {b.contract}</Muted> : null}
                {b.licensee ? <Muted>{b.licensee}</Muted> : null}
              </View>
            ) : null}
            <Text style={styles.prices}>
              {Object.entries(b.pricesCents)
                .map(([s, c]) => `${s} ${c}¢`)
                .join('  ·  ') || 'No prices set'}
            </Text>
          </Card>
        );
      })}
      <Button title="Open a map or file" subtitle="New block from a GeoPDF or photo, a plan, or crew files" variant={blocks && blocks.length > 0 ? 'secondary' : 'primary'} busy={flow.busy} onPress={flow.pick} />
      <Button title="New blank block" variant="ghost" onPress={() => router.push('/boss/block-form')} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  headerButton: { minHeight: touch.min },
  name: { fontSize: font.large, fontWeight: '700', color: colors.text },
  meta: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  prices: { fontSize: font.body, color: colors.textMuted },
}));
