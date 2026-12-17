import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { font, radii, spacing, touch } from './theme';

/** The one Emergency control, the same pill in every header so it is found without reading. */
export function EmergencyButton({ blockId }: { blockId?: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Emergency"
      onPress={() => router.push(blockId ? `/emergency?blockId=${blockId}` : '/emergency')}
      style={({ pressed }) => [styles.sos, pressed && styles.pressed]}
    >
      <Ionicons name="medkit" size={18} color={colors.danger} />
      <Text style={styles.sosText} maxFontSizeMultiplier={1.3}>Emergency</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  sos: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: touch.min,
    paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.dangerBg,
  },
  sosText: { color: colors.danger, fontWeight: '800', fontSize: font.small },
  pressed: { opacity: 0.7 },
}));
