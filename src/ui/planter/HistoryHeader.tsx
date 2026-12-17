import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useColors } from '../appearance';
import { useSidebar } from '../Sidebar';
import { radii, spacing, touch, typo } from '../theme';

export function HistoryHeader({ title, blockId }: { title: string; blockId?: string }) {
  const styles = useStyles();
  const colors = useColors();
  const openMenu = useSidebar();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.row, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open menu" onPress={openMenu} style={styles.menu}>
        <Ionicons name="menu" size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Emergency" style={styles.sos}
        onPress={() => router.push(blockId ? `/emergency?blockId=${blockId}` : '/emergency')}>
        <Ionicons name="medkit" size={18} color={colors.danger} />
        <Text style={styles.red} maxFontSizeMultiplier={1.25}>Emergency</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  row: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: c.bg },
  menu: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: c.surfaceRaised },
  title: { ...typo.largeTitle, color: c.text, flex: 1 },
  sos: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, backgroundColor: c.dangerBg, borderRadius: radii.pill },
  red: { ...typo.subhead, color: c.danger, fontWeight: '800' },
}));
