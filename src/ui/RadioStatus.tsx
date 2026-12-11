import { router, usePathname } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBossRadio, usePlanterRadio } from './crewRadio';
import { radioStatusText } from './radioStatusText';
import { makeStyles } from './appearance';
import { spacing, typo } from './theme';

type PlanterRadio = NonNullable<ReturnType<typeof usePlanterRadio>>;
type BossRadio = NonNullable<ReturnType<typeof useBossRadio>>;

function stateOf(planter: PlanterRadio | null | undefined, radio: PlanterRadio | BossRadio) {
  return {
    boss: !planter,
    connected: radio.radioConnected,
    reconnecting: radio.reconnecting,
    paired: !!radio.rememberedRadio || radio.pairMatches,
    pending: planter?.bagSync.pending ?? 0,
    fileOnly: planter?.bagSync.fileOnly ?? 0,
  };
}

/**
 * Whether the radio bar has something to say. With no radio set up and nothing waiting on this
 * phone, it stays hidden (Crew radio is in Settings and on the block screen), so 44 pt of
 * "No radio set up" does not sit under every screen of a crew that has no radios yet.
 */
export function useRadioBarShown(): boolean {
  const planter = usePlanterRadio();
  const boss = useBossRadio();
  const radio = planter ?? boss;
  if (!radio) return false;
  const s = stateOf(planter, radio);
  return s.connected || s.reconnecting || s.paired || (!s.boss && s.pending + s.fileOnly > 0);
}

/** Local link state and application-level upload receipts have different meanings. */
export function RadioStatus() {
  const styles = useStyles();
  const planter = usePlanterRadio();
  const boss = useBossRadio();
  const radio = planter ?? boss;
  const shown = useRadioBarShown();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (!radio || !shown || path === '/' || path === '/mesh' || path === '/emergency') return null;
  const text = radioStatusText(stateOf(planter, radio));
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
  caption: { ...typo.subhead, fontWeight: '600', color: colors.text },
}));
