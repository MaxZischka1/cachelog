import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Block, ID, PlanContent } from '../core/types';
import { BlockMap, type MapPin } from '../map';
import { makeStyles, useColors } from './appearance';
import { radii, spacing, touch, typo } from './theme';

/**
 * A still picture of the block map for a screen that is mostly words.
 * The map ignores touches so it never steals the page's scroll; the whole
 * preview is one button when there is a full map to open.
 */
export function MapPreview({ block, plan, pins, highlightIds, onOpen, openLabel = 'Open map', height = 200 }: {
  block: Block;
  plan: PlanContent | null;
  pins?: MapPin[];
  highlightIds?: ID[];
  onOpen?: () => void;
  openLabel?: string;
  height?: number;
}) {
  const styles = useStyles();
  const colors = useColors();
  const map = (
    <View pointerEvents="none" style={styles.map}>
      <BlockMap block={block} plan={plan} pins={pins} highlightIds={highlightIds} showUserLocation={false} style={styles.map} />
    </View>
  );
  if (!onOpen) return <View style={[styles.wrap, { height }]}>{map}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={openLabel} onPress={onOpen}
      style={({ pressed }) => [styles.wrap, { height }, pressed && styles.pressed]}>
      {map}
      <View style={styles.open}>
        <Ionicons name="expand-outline" size={18} color={colors.primaryText} />
        <Text style={styles.openText}>{openLabel}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { borderRadius: radii.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surface },
  map: { flex: 1 },
  open: {
    position: 'absolute', right: spacing.sm, bottom: spacing.sm, minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: colors.primary,
  },
  openText: { ...typo.label, color: colors.primaryText },
  pressed: { opacity: 0.85 },
}));
