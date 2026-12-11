import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { radii, spacing, tabular, touch, typo } from './theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * An inset grouped list: one rounded box, rows split by hairlines. Use it for runs of similar things
 * (planters, pieces, menu rows) instead of a stack of separate cards, so a crew of 18 fits on about
 * two screens. `readOnly` gives the box the soft edge for lists you can't tap.
 */
export function List({ children, readOnly, style }: { children: React.ReactNode; readOnly?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <View style={[styles.list, readOnly && styles.listReadOnly, style]}>
      {rows.map((row, i) => (
        <React.Fragment key={React.isValidElement(row) && row.key != null ? row.key : i}>
          {i > 0 ? <View style={styles.separator} /> : null}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  /** One line under the title: counts, status, a hint. */
  subtitle?: string;
  /** Right-hand readout, in tabular figures (a count, a total). */
  value?: string;
  /** Small line under the value (earnings under a count). */
  valueDetail?: string;
  icon?: IconName;
  /** Replaces the value, for a flag or badge on the right. */
  accessory?: React.ReactNode;
  /** Extra lines under the subtitle, such as warning flags. */
  children?: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  /** Defaults to on for rows that open something. */
  chevron?: boolean;
  accessibilityLabel?: string;
}

/** One row: name left, number right. At least 56 pt tall for gloved hands. */
export function ListRow({ title, subtitle, value, valueDetail, icon, accessory, children, onPress, disabled, chevron, accessibilityLabel }: ListRowProps) {
  const colors = useColors();
  const styles = useStyles();
  const body = (
    <>
      {icon ? <Ionicons name={icon} size={22} color={colors.primaryInk} /> : null}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
        {children}
      </View>
      {accessory ?? (value !== undefined ? (
        <View style={styles.values}>
          <Text style={styles.value} numberOfLines={1}>{value}</Text>
          {valueDetail ? <Text style={styles.valueDetail} numberOfLines={1}>{valueDetail}</Text> : null}
        </View>
      ) : null)}
      {onPress && (chevron ?? true) ? <Ionicons name="chevron-forward" size={20} color={colors.textMuted} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  const label = accessibilityLabel ?? [title, subtitle, value, valueDetail].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, disabled && styles.off, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  list: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  listReadOnly: { borderColor: colors.borderLight },
  // Inset from the left so the hairline reads as "same group", like iOS.
  separator: { height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.separator, marginLeft: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.min, paddingVertical: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.md },
  texts: { flex: 1, gap: 2 },
  title: { ...typo.label, color: colors.text },
  subtitle: { ...typo.subhead, color: colors.textMuted },
  values: { alignItems: 'flex-end', flexShrink: 0 },
  value: { ...typo.headline, color: colors.text, ...tabular },
  valueDetail: { ...typo.subhead, color: colors.textMuted, ...tabular },
  off: { opacity: 0.45 },
  pressed: { backgroundColor: colors.surfaceRaised },
}));
