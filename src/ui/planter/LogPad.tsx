import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { formatCount } from '../../core/tally';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, tabular, touch, typo } from '../theme';

/** Presets select the load. The keyboard opens direct entry. */
export const AMOUNTS = [100, 200, 300, 400];
// Leave room for five 56 pt targets on narrow phones.
const FULL_PAD_WIDTH = (AMOUNTS.length + 1) * touch.min + AMOUNTS.length * spacing.sm + 2 * spacing.lg;

export interface LogPadProps {
  speciesOptions: readonly string[];
  species: string | undefined;
  cacheName: string | undefined;
  compact: boolean;
  amount?: number;
  /** After the first bag-up the big button says "Add another 200", so a second tap reads as intended. */
  loggedToday?: boolean;
  onAmount: (amount: number) => void;
  onSpecies: (species: string) => void;
  onLog: (count: number) => void;
  onPickCache: () => void;
  onOther: () => void;
  onFlag: () => void;
  onFinish: () => void;
  onSend: () => void;
  sending: boolean;
}

/**
 * The fixed logging pad. Handlers must be stable (see the screen) so that logging a bag-up, which
 * moves the day count above, leaves the pad's own views alone; its keys only redraw when what they
 * show changes. Press feedback is the Pressable's own state, immediate on touch-down.
 */
export const LogPad = memo(function LogPad(p: LogPadProps) {
  const colors = useColors();
  const styles = useStyles();
  const { compact, species, amount } = p;
  const narrow = useWindowDimensions().width < FULL_PAD_WIDTH;
  const ready = !!species && !!p.cacheName;
  const prompt = !p.cacheName ? 'No cache in plan' : 'No species in plan';
  return (
    <View style={[styles.pad, narrow && styles.narrowPad]}>
      <View style={styles.chips}>
        {/* Many species scroll sideways; the cache picker stays put and the row never grows. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={p.speciesOptions.length > 1 ? styles.chipScroll : styles.single} contentContainerStyle={styles.chipRow}>
          {p.speciesOptions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityState={{ selected: s === species }}
              onPress={() => p.onSpecies(s)}
              style={({ pressed }) => [styles.chip, s === species && styles.chipOn, pressed && styles.pressed]}
            >
              {s === species && <Ionicons name="checkmark" color={colors.primaryText} size={16} style={styles.chipCheck} />}
              <Text style={[styles.chipText, s === species && styles.chipTextOn]}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={`Bagging up from ${p.cacheName ?? 'no cache'}. Change cache`}
          onPress={p.onPickCache} style={({ pressed }) => [styles.cacheLink, p.speciesOptions.length === 1 && styles.wideCache, pressed && styles.pressed]}>
          <Ionicons name="cube-outline" size={18} color={colors.text} />
          <Text style={styles.cacheText} numberOfLines={2}>{p.cacheName ?? 'Pick cache'}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.text} />
        </Pressable>
      </View>
      <View style={[styles.amounts, narrow && styles.narrowAmounts]}>
        {AMOUNTS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Select ${n} trees per bag-up`}
            accessibilityState={{ selected: amount === n }}
            onPress={() => p.onAmount(n)}
            style={({ pressed }) => [styles.amount, amount === n && styles.selected, pressed && styles.pressed]}
          >
            {amount === n && <Ionicons name="checkmark" color={colors.primaryText} size={15} style={styles.amountCheck} />}
            <Text style={[styles.amountText, amount === n && styles.chipTextOn]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{n}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Type tree count" disabled={!ready} accessibilityState={{ disabled: !ready }}
          onPress={p.onOther} style={({ pressed }) => [styles.amount, !ready && styles.inactive, pressed && styles.pressed]}>
          <Ionicons name="keypad-outline" color={ready ? colors.text : colors.disabledText} size={24} />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ready ? amount ? `Add ${amount} trees, ${species}` : 'Add trees' : prompt}
        accessibilityHint={ready ? amount ? `Logs this load at ${p.cacheName}` : `Enter a count for ${species} at ${p.cacheName}` : undefined}
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={amount ? () => p.onLog(amount) : p.onOther}
        style={({ pressed }) => [styles.log, { minHeight: compact ? 74 : 94 }, !ready && styles.inactive, pressed && styles.pressed]}
      >
        <Text style={[styles.logTitle, !ready && styles.inactiveText]} maxFontSizeMultiplier={1.3}>
          {ready ? amount ? p.loggedToday ? `Add another ${formatCount(amount)}` : `Add ${formatCount(amount)} trees` : 'Add trees' : prompt}
        </Text>
        {ready && <Text style={styles.load} numberOfLines={1}>{species} · {p.cacheName ?? 'Pick cache'}</Text>}
      </Pressable>
      <View style={styles.secondRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Flag this spot" onPress={p.onFlag} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Ionicons name="flag-outline" size={20} color={colors.text} />
          <Text style={styles.actionText}>Flag</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable accessibilityRole="button" accessibilityLabel="Share my day as a file" accessibilityHint="For AirDrop or a message when there is no signal"
          disabled={p.sending} accessibilityState={{ busy: p.sending }} onPress={p.onSend} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          {p.sending ? <ActivityIndicator color={colors.text} /> : <Ionicons name="share-outline" size={21} color={colors.text} />}
          <Text style={styles.actionText}>Share file</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable accessibilityRole="button" accessibilityLabel="Finish planting" onPress={p.onFinish} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Ionicons name="stop-circle-outline" size={21} color={colors.text} />
          <Text style={styles.actionText}>Finish</Text>
        </Pressable>
      </View>
    </View>
  );
});

const useStyles = makeStyles((colors) => ({
  action: { flex: 1, minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionText: { flexShrink: 1, color: colors.text, fontSize: font.small, fontWeight: '700' },
  divider: { width: 1, backgroundColor: colors.separator, height: 22 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderLight, backgroundColor: colors.surface, borderTopLeftRadius: radii.card, borderTopRightRadius: radii.card },
  secondRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  log: { borderRadius: radii.card, backgroundColor: colors.primary, borderWidth: 1, borderColor: colors.primaryInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  inactive: { backgroundColor: colors.disabledBg, borderColor: colors.disabledBorder },
  logTitle: { fontSize: font.title, fontWeight: '800', color: colors.primaryText, textAlign: 'center', ...tabular },
  inactiveText: { color: colors.disabledText, fontSize: font.large },
  load: { fontSize: font.body, fontWeight: '700', color: colors.primaryText },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chipScroll: { flex: 1 },
  single: { flexGrow: 0, flexShrink: 1, maxWidth: '38%' },
  wideCache: { flex: 1, maxWidth: '100%' },
  chipRow: { gap: spacing.sm, alignItems: 'center' },
  chip: { minHeight: touch.min, minWidth: 68, paddingHorizontal: 21, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipCheck: { position: 'absolute', left: 5 },
  amountCheck: { position: 'absolute', top: 1, right: 3 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primaryInk },
  chipText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.primaryText },
  cacheLink: {
    flexShrink: 0, maxWidth: '47%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, minHeight: touch.min, paddingHorizontal: spacing.sm, borderRadius: radii.control,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surfaceRaised,
  },
  cacheText: { ...typo.label, color: colors.text, flexShrink: 1 },
  narrowPad: { paddingHorizontal: spacing.sm },
  narrowAmounts: { gap: 6 },
  amounts: { flexDirection: 'row', gap: spacing.sm },
  amount: { flex: 1, minHeight: touch.min, borderRadius: radii.control, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  // The app's one selected style: the primary fill with its pale edge.
  selected: { backgroundColor: colors.primary, borderColor: colors.primaryInk, borderWidth: 2 },
  amountText: { fontSize: font.large, fontWeight: '800', color: colors.text, ...tabular },
}));
