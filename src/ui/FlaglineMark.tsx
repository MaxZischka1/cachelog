import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { useColors } from './appearance';
import { fonts } from './theme';

/**
 * The Flagline mark from the website: a strip of pink flagging tape with notched ends, tilted as if
 * tied to a branch, next to the name in Big Shoulders. `onPhoto` keeps the name bone-white for use
 * over a photo or the dark band, in both appearances.
 */
export function FlaglineMark({ size = 28, onPhoto = false }: { size?: number; onPhoto?: boolean }) {
  const colors = useColors();
  const w = size * 1.2;
  const h = size / 2;
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Flagline">
      <Svg width={w} height={h} style={styles.tape}>
        <Polygon
          points={`0,0 ${w},0 ${w * 0.88},${h / 2} ${w},${h} 0,${h} ${w * 0.12},${h / 2}`}
          fill={colors.tape}
        />
      </Svg>
      <Text style={[styles.word, { fontSize: size, lineHeight: size * 1.1, color: onPhoto ? colors.bandText : colors.text }]}>Flagline</Text>
    </View>
  );
}

/** The tape strip alone, for small places (a list row, a badge). */
export function TapeBit({ size = 14 }: { size?: number }) {
  const colors = useColors();
  const w = size * 2.4;
  return (
    <Svg width={w} height={size} style={styles.tape} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polygon points={`0,0 ${w},0 ${w * 0.88},${size / 2} ${w},${size} 0,${size} ${w * 0.12},${size / 2}`} fill={colors.tape} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tape: { transform: [{ rotate: '-8deg' }] },
  word: { fontFamily: fonts.display, fontWeight: '800', letterSpacing: 0.3 },
});
