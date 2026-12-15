import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { formatCount } from '../../core/tally';
import { makeStyles, useColors } from '../appearance';
import { Button } from '../Button';
import { font, radii, spacing, tabular, touch } from '../theme';

/** Presets select the load. Only the large button records it. */
export const AMOUNTS = [100, 200, 300, 400];
/** Brings the 48 pt chips on a short phone up to a gloved target without moving the pad. */
const CHIP_SLOP = { top: 4, bottom: 4 };

export interface LogPadProps {
  speciesOptions: readonly string[];
  species: string | undefined;
  cacheName: string | undefined;
  compact: boolean;
  amount?: number;
  onAmount: (amount: number) => void;
  onSpecies: (species: string) => void;
  onLog: (count: number) => void;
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
  const { compact, species, amount } = p;
  const ready = !!amount && !!species;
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
      <View style={styles.amounts}>
        {AMOUNTS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Select ${n} trees per bag-up`}
            accessibilityState={{ selected: amount === n }}
            onPress={() => p.onAmount(n)}
            style={({ pressed }) => [styles.amount, amount === n && styles.selected, pressed && styles.pressed]}
          >
            <Text style={[styles.amountText, amount === n && styles.chipTextOn]} maxFontSizeMultiplier={1.3}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ready ? `Log bag-up, ${amount} ${species}` : 'Choose a species and amount to log a bag-up'}
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={() => ready && p.onLog(amount)}
        style={({ pressed }) => [styles.log, { minHeight: compact ? 80 : 100 }, !ready && styles.inactive, pressed && styles.pressed]}
      >
        <Text style={[styles.logTitle, !ready && styles.inactiveText]} maxFontSizeMultiplier={1.3}>
          {ready ? `Log bag-up  +${formatCount(amount)}` : amount ? 'Choose species' : 'Choose amount'}
        </Text>
        {ready && <Text style={styles.load} numberOfLines={1}>{species} · {p.cacheName ?? 'Pick cache'}</Text>}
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
  log: { borderRadius: radii.card, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.primaryInk, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  inactive: { backgroundColor: colors.disabledBg, borderColor: colors.disabledBorder },
  logTitle: { fontSize: font.title, fontWeight: '800', color: colors.primaryText, textAlign: 'center', ...tabular },
  inactiveText: { color: colors.textMuted, fontSize: font.large },
  load: { fontSize: font.body, fontWeight: '700', color: colors.primaryText },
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
  amount: { flex: 1, minHeight: touch.min, borderRadius: radii.control, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.text, borderColor: colors.text },
  amountText: { fontSize: font.large, fontWeight: '800', color: colors.text, ...tabular },
}));
