import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from './appearance';
import { type Colors, font, radii, spacing, touch, typo } from './theme';

/** `remove` is a quiet destructive action: text only, in the hazard colour, for rows like "Remove from plan". */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'remove';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** 'big' for the main actions on a home screen. */
  size?: 'normal' | 'big' | 'small';
  disabled?: boolean;
  busy?: boolean;
  /** Secondary line under the title (e.g. "Draft has 3 changes"). */
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({ title, onPress, variant = 'primary', size = 'normal', disabled, busy, subtitle, style, accessibilityLabel }: ButtonProps) {
  const colors = useColors();
  const off = disabled || busy;
  // Disabled goes flat grey rather than a faded colour (a faded accent reads as a different, paler
  // button). Busy keeps its colour: the job is running, the button has not changed meaning.
  const v = disabled && !busy && variant !== 'ghost' && variant !== 'remove' ? disabledFor(colors) : variantsFor(colors)[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'big' && styles.big,
        size === 'small' && styles.small,
        !!subtitle && styles.withSubtitle,
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && !off && styles.pressed,
        disabled && !busy && (variant === 'ghost' || variant === 'remove') && styles.ghostDisabled,
        style,
      ]}
    >
      <View style={styles.inner}>
        {busy ? <ActivityIndicator color={v.text} /> : null}
        <View style={styles.texts}>
          <Text style={[styles.title, size === 'big' && styles.titleBig, size === 'small' && styles.titleSmall, { color: v.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.subtitle, { color: v.text }]}>{subtitle}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const variantsFor = (colors: Colors): Record<ButtonVariant, { bg: string; text: string; border: string }> => ({
  primary: { bg: colors.primary, text: colors.primaryText, border: colors.primaryInk },
  secondary: { bg: colors.secondary, text: colors.secondaryText, border: colors.border },
  danger: { bg: colors.dangerFill, text: colors.dangerText, border: colors.dangerFill },
  ghost: { bg: 'transparent', text: colors.primaryInk, border: 'transparent' },
  remove: { bg: 'transparent', text: colors.danger, border: 'transparent' },
});

const disabledFor = (colors: Colors) => ({ bg: colors.disabledBg, text: colors.disabledText, border: colors.disabledBorder });

const styles = StyleSheet.create({
  base: {
    minHeight: touch.min,
    borderRadius: radii.control,
    borderWidth: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
  big: { minHeight: touch.big, paddingVertical: spacing.md },
  withSubtitle: { paddingVertical: spacing.md },
  small: { minHeight: touch.min, paddingHorizontal: spacing.md },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  texts: { alignItems: 'center', flexShrink: 1 },
  title: { ...typo.label, textAlign: 'center' },
  titleBig: { fontSize: font.large },
  titleSmall: { fontWeight: '600' },
  subtitle: { ...typo.subhead, marginTop: 2, opacity: 0.85, textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  ghostDisabled: { opacity: 0.45 },
});
