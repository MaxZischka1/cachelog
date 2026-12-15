import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { formatCount } from '../../core/tally';
import { makeStyles, useColors } from '../appearance';
import { Button } from '../Button';
import { font, radii, spacing, tabular, touch } from '../theme';

/** Bundle-of-trees amounts offered as one-tap buttons. */
export const AMOUNTS = [100, 200, 300, 400];
/** Brings the 48 pt chips on a short phone up to a gloved target without moving the pad. */
const CHIP_SLOP = { top: 4, bottom: 4 };

export interface LogPadProps {
  speciesOptions: readonly string[];
  species: string | undefined;
  cacheName: string | undefined;
  compact: boolean;
  /** The bag-up "Same as last" would repeat. Primitives, so a tap that changes only the count of the day does not redraw the pad. */
  lastCount: number | undefined;
  lastSpecies: string | undefined;
  onSpecies: (species: string) => void;
  onLog: (count: number, species?: string) => void;
  onPickCache: () => void;
  onOther: () => void;
  onFlag: () => void;
}

/**
 * The fixed logging pad. Handlers must be stable (see the screen) so that logging a bag-up, which
 * moves the day count above, leaves the pad's own views alone; its keys only redraw when what they
 * show changes. Press feedback is the Pressable's own state, immediate on touch-down.
 */
export const LogPad = memo(function LogPad(p: LogPadProps) {
  const colors = useColors();
  const styles = useStyles();
  const { compact, species, lastCount, lastSpecies } = p;
  const keyHeight = { height: compact ? 56 : 76 };
  const hasLast = lastCount !== undefined && lastSpecies !== undefined;
  return (
    <View style={styles.pad}>
      <View style={styles.chips}>
        {/* Many species scroll sideways; the cache picker stays put and the row never grows. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
          {p.speciesOptions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityState={{ selected: s === species }}
              onPress={() => p.onSpecies(s)}
              hitSlop={CHIP_SLOP}
              style={[styles.chip, !compact && styles.chipTall, s === species && styles.chipOn]}
            >
              <Text style={[styles.chipText, s === species && styles.chipTextOn]}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={`Bagging up from ${p.cacheName ?? 'no cache'}. Change cache`} onPress={p.onPickCache} hitSlop={CHIP_SLOP} style={[styles.cacheLink, !compact && styles.chipTall]}>
          <Ionicons name="cube-outline" size={18} color={colors.textMuted} />
          <Text style={styles.cacheText} numberOfLines={1}>{p.cacheName ?? 'Pick cache'}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      {[AMOUNTS.slice(0, 2), AMOUNTS.slice(2)].map((pair) => (
        <View key={pair[0]} style={styles.amounts}>
          {pair.map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`Log ${n} ${species ?? ''}`}
              onPress={() => p.onLog(n)}
              style={({ pressed }) => [styles.amount, keyHeight, pressed && styles.amountPressed]}
            >
              <Text style={styles.amountText} maxFontSizeMultiplier={1.4}>+{n}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      {/* The slot is always here, so nothing below or above it moves after the first bag-up. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasLast ? `Log ${lastCount} ${lastSpecies} again` : 'Same as last, available after your first bag-up'}
        accessibilityState={{ disabled: !hasLast }}
        disabled={!hasLast}
        onPress={() => hasLast && p.onLog(lastCount, lastSpecies)}
        style={({ pressed }) => [styles.repeat, { height: compact ? 56 : 64 }, !hasLast && styles.repeatEmpty, pressed && styles.pressed]}
      >
        <Text style={[styles.repeatValue, !hasLast && styles.repeatValueEmpty]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {hasLast ? `Same as last  +${formatCount(lastCount)} ${lastSpecies}` : 'Same as last'}
        </Text>
      </Pressable>
      <View style={styles.secondRow}>
        <Button style={styles.flex} title={compact ? 'Other' : 'Other amount'} accessibilityLabel="Other amount" variant="secondary" onPress={p.onOther} />
        <Button style={styles.flex} title="Flag this spot" variant="secondary" onPress={p.onFlag} />
      </View>
    </View>
  );
});

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  secondRow: { flexDirection: 'row', gap: spacing.sm },
  repeat: { borderRadius: radii.control, backgroundColor: colors.primary, borderWidth: 1.5, borderColor: colors.primaryInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  repeatEmpty: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  repeatValue: { fontSize: font.large + 2, fontWeight: '800', color: colors.primaryText, ...tabular },
  repeatValueEmpty: { color: colors.textMuted, fontWeight: '600' },

  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chipScroll: { flex: 1 },
  chipRow: { gap: spacing.sm, alignItems: 'center' },
  chip: { minHeight: 48, minWidth: 56, paddingHorizontal: spacing.lg, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipTall: { minHeight: touch.min },
  chipOn: { backgroundColor: colors.text },
  chipText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.bg },
  cacheLink: { flexShrink: 0, maxWidth: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 48 },
  cacheText: { fontSize: font.body, color: colors.textMuted, fontWeight: '700', flexShrink: 1 },
  amounts: { flexDirection: 'row', gap: spacing.sm },
  amount: { flex: 1, borderRadius: radii.control, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  amountPressed: { backgroundColor: colors.primaryMuted },
  amountText: { fontSize: font.title, fontWeight: '800', color: colors.text, ...tabular },
}));
