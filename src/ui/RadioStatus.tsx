import { router, usePathname } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBossRadio, usePlanterRadio } from './crewRadio';
import { radioStatusText } from './radioStatusText';
import { makeStyles } from './appearance';
import { font, spacing } from './theme';

/** Local link state and application-level upload receipts have different meanings. */
export function RadioStatus() {
  const styles = useStyles();
  const planter = usePlanterRadio();
  const boss = useBossRadio();
  const radio = planter ?? boss;
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (!radio || path === '/' || path === '/mesh' || path === '/emergency') return null;
  const text = radioStatusText({
    boss: !planter,
    connected: radio.radioConnected,
    reconnecting: radio.reconnecting,
    paired: !!radio.rememberedRadio || radio.pairMatches,
    pending: planter?.bagSync.pending ?? 0,
    fileOnly: planter?.bagSync.fileOnly ?? 0,
  });
  const blockId = radio.block?.id;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${text}. Open crew radio`}
      onPress={() => router.push(blockId ? { pathname: '/mesh', params: { blockId } } : '/mesh')}
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
      <Text style={styles.caption} numberOfLines={2}>{text}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.xs,
    borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  caption: { color: colors.text, fontSize: font.small, fontWeight: '600' },
}));
