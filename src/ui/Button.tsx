import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from './appearance';
import { font, radii, spacing, touch, type Colors } from './theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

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
  const v = variantsFor(colors)[variant];
  const off = disabled || busy;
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
        off && styles.disabled,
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
});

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
  small: { minHeight: 48, paddingHorizontal: spacing.md },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  texts: { alignItems: 'center', flexShrink: 1 },
  title: { fontSize: font.body, fontWeight: '700', textAlign: 'center' },
  titleBig: { fontSize: font.large },
  titleSmall: { fontSize: font.body, fontWeight: '600' },
  subtitle: { fontSize: font.small, marginTop: 2, opacity: 0.85, textAlign: 'center' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.4 },
});
