import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useColors } from '../appearance';
import { EmergencyButton } from '../EmergencyButton';
import { useSidebar } from '../Sidebar';
import { radii, spacing, touch, typo } from '../theme';

export function HistoryHeader({ title, blockId, showEmergency = true }: { title: string; blockId?: string; showEmergency?: boolean }) {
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
      {showEmergency ? <EmergencyButton blockId={blockId} /> : null}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  row: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: c.bg },
  menu: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: c.surfaceRaised },
  title: { ...typo.largeTitle, color: c.text, flex: 1 },
}));
