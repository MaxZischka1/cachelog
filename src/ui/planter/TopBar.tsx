import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, touch, typo } from '../theme';

/**
 * Large-title header for the planter tabs: title, one line of context, and the two things that must
 * always be one tap away: Emergency and Settings. Keep titles short: they share the row.
 */
export function TopBar({ title, subtitle, blockId, back }: { back?: boolean; title: string; subtitle?: string; blockId?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const short = useWindowDimensions().height < 740;
  return (
    <View style={[styles.wrap, short && styles.wrapShort, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.row}>
        {back ? <Pressable accessibilityRole="button" accessibilityLabel="Back" style={styles.icon}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/planter')}>
          <Ionicons name="chevron-back" color={colors.text} size={24} />
        </Pressable> : null}
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {title}
        </Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Emergency"
            onPress={() => router.push(blockId ? `/emergency?blockId=${blockId}` : '/emergency')}
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed }) => [styles.sos, pressed && styles.pressed]}
          >
            <Ionicons name="medkit" size={18} color={colors.danger} />
            <Text style={styles.sosText} maxFontSizeMultiplier={1.3}>Emergency</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
            hitSlop={8}
            style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
          >
            <Ionicons name="settings-outline" size={22} color={colors.text} />
          </Pressable>
        </View>
      </View>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, backgroundColor: colors.bg },
  wrapShort: { paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  title: { ...typo.largeTitle, color: colors.text, flexShrink: 1 },
  subtitle: { ...typo.subhead, color: colors.textMuted, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerBg,
  },
  sosText: { color: colors.danger, fontWeight: '800', fontSize: font.small },
  icon: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  pressed: { opacity: 0.7 },
}));
