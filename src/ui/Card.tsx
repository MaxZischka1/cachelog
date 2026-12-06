import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { font, radii, spacing } from './theme';

export interface CardProps {
  title?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  /** Trailing chevron: this card opens something. */
  chevron?: boolean;
  tone?: 'normal' | 'warning' | 'ok' | 'danger';
  style?: StyleProp<ViewStyle>;
}

export function Card({ title, children, onPress, chevron, tone = 'normal', style }: CardProps) {
  const colors = useColors();
  const styles = useStyles();
  const toneStyle = tone === 'warning' ? styles.warning : tone === 'ok' ? styles.ok : tone === 'danger' ? styles.danger : null;
  const content = (
    <>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children}
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, toneStyle, pressed && styles.pressed, style]}>
        {chevron ? (
          <View style={styles.withChevron}>
            <View style={styles.grow}>{content}</View>
            <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
          </View>
        ) : (
          content
        )}
      </Pressable>
    );
  }
  return <View style={[styles.card, toneStyle, style]}>{content}</View>;
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  warning: { backgroundColor: colors.warningBg, borderColor: colors.warning, borderWidth: 1 },
  ok: { backgroundColor: colors.okBg, borderColor: colors.ok },
  danger: { backgroundColor: colors.dangerBg, borderColor: colors.danger, borderWidth: 1 },
  title: { fontSize: font.small, fontWeight: '700', color: colors.textMuted },
  pressed: { opacity: 0.7 },
  withChevron: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, gap: spacing.sm },
}));
