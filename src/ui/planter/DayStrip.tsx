import React from 'react';
import { Text, View } from 'react-native';
import { formatCount } from '../../core/tally';
import { makeStyles } from '../appearance';
import { font, spacing, tabular } from '../theme';
import { UndoToast, type Undoable } from '../UndoToast';
import type { Held } from './notice';

/**
 * Today's count, always on screen above the scrolling part. Messages (undo, held tap) take the space
 * beside or under the number instead of floating, so they never cover the assignment or the hazard line. The
 * strip keeps its height with or without one.
 */
export function DayStrip({ trees, summary, compact, item, held, onDone }: {
  trees: number;
  summary: string;
  compact: boolean;
  item: Undoable | null;
  held: Held | null;
  onDone: () => void;
}) {
  const styles = useStyles();
  const talking = !!(item || held);
  if (!compact) {
    // Room enough: the count stays full size and the message takes the line under it, in a slot of
    // fixed height, so logging a bag-up never shrinks the number it just changed.
    return (
      <View style={[styles.strip, styles.stripTall]}>
        <View style={styles.hero}>
          <Text style={[styles.number, styles.numberTall]} accessibilityLabel={`${trees} trees today`} maxFontSizeMultiplier={1.2}>
            {formatCount(trees)}
          </Text>
          <Text style={styles.label} maxFontSizeMultiplier={1.2}>trees today</Text>
        </View>
        <View style={styles.slot}>
          {talking ? null : <Text style={styles.summary} numberOfLines={1} maxFontSizeMultiplier={1.2}>{summary}</Text>}
          {/* Always mounted: its undo timer must run on while a held tap speaks over it. */}
          <UndoToast line item={item} held={held} onDone={onDone} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.strip, styles.stripCompact, talking && styles.talking]}>
      <View>
        <View style={styles.hero}>
          <Text
            style={[styles.number, styles.numberSmall]}
            accessibilityLabel={`${trees} trees today`}
            maxFontSizeMultiplier={1.2}
          >
            {formatCount(trees)}
          </Text>
          {talking ? null : <Text style={styles.label} maxFontSizeMultiplier={1.2}>trees today</Text>}
        </View>
        <Text style={talking ? styles.under : styles.summary} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {talking ? 'trees today' : summary}
        </Text>
      </View>
      {/* Always mounted: its undo timer must run on while a held tap speaks over it. */}
      <UndoToast inline item={item} held={held} onDone={onDone} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  strip: { paddingHorizontal: spacing.lg, marginBottom: spacing.xs, justifyContent: 'center' },
  stripCompact: { minHeight: 76 },
  stripTall: { minHeight: 128 },
  talking: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: spacing.sm },
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  number: { fontSize: font.hero, lineHeight: 90, fontWeight: '800', color: colors.text, letterSpacing: -2, ...tabular },
  numberSmall: { fontSize: 44, lineHeight: 52 },
  numberTall: { lineHeight: 84 },
  slot: { minHeight: 44, justifyContent: 'center' },
  label: { fontSize: font.large, fontWeight: '600', color: colors.textMuted },
  summary: { fontSize: font.body, lineHeight: 22, fontWeight: '600', color: colors.textMuted, ...tabular },
  under: { fontSize: font.small, lineHeight: 20, fontWeight: '600', color: colors.textMuted },
}));
