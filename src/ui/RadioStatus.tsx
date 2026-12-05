import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBossRadio, usePlanterRadio } from './crewRadio';
import { colors, font, spacing } from './theme';

/** Local link state and application-level upload receipts have different meanings. */
export function RadioStatus() {
  const planter = usePlanterRadio();
  const boss = useBossRadio();
  const radio = planter ?? boss;
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (!radio || path === '/' || path === '/mesh' || path === '/emergency') return null;
  const link = radio.radioConnected ? 'Radio connected' : radio.reconnecting ? 'Reconnecting radio' : 'Radio offline';
  const queue = planter?.bagSync;
  const details = [link];
  if (queue?.pending) details.push(`${queue.pending} awaiting receipt`);
  if (queue?.fileOnly) details.push(`${queue.fileOnly} by file`);
  const blockId = radio.block?.id;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${details.join(', ')}. Open crew radio`}
      onPress={() => router.push(blockId ? { pathname: '/mesh', params: { blockId } } : '/mesh')}
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
      <Text style={styles.caption}>{details.join(' · ')}{radio.radioConnected || radio.reconnecting ? '' : ' · Tap to connect'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.xs,
    borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  caption: { color: colors.text, fontSize: font.small, fontWeight: '600' },
});
