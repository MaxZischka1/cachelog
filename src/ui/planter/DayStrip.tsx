import React, { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { formatCount } from '../../core/tally';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, tabular } from '../theme';
import { UndoToast, type Undoable } from '../UndoToast';
import type { Held } from './notice';

const Contours = memo(function Contours() {
  const { contour } = useColors().illustration;
  return (
    <Svg width={156} height={120} viewBox="0 0 156 120" style={{ position: 'absolute', right: 0, top: 0 }} pointerEvents="none">
      {Array.from({ length: 16 }, (_, i) => (
        <Path key={i} d="M-10 -12 C40 12 31 60 75 52 S115 115 175 98"
          transform={`translate(${i * 8}, ${-i * 4})`} stroke={contour} strokeWidth="1.1" opacity={0.27} fill="none" />
      ))}
    </Svg>
  );
});

/** The summary and confirmation share a slot so logging doesn't push the controls around. */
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
  return (
    <View style={styles.panel}>
      <Contours />
      <View style={styles.row}>
        <Text style={[styles.count, compact && styles.small]} numberOfLines={1} adjustsFontSizeToFit
          accessibilityLabel={`${trees} trees today`} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15}>
          {formatCount(trees)}
        </Text>
        <Text style={styles.label} maxFontSizeMultiplier={1.15}>trees today</Text>
      </View>
      <View style={[styles.slot, talking && styles.notice]}>
        {!talking && <Text style={styles.summary} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{summary}</Text>}
        <UndoToast line item={item} held={held} onDone={onDone} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  panel: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, backgroundColor: colors.bandPanel, borderRadius: radii.card, overflow: 'hidden', borderColor: colors.borderLight, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: spacing.lg, gap: spacing.md },
  count: { ...tabular, fontSize: 66, lineHeight: 78, letterSpacing: -2, fontWeight: '800', color: colors.bandText, flexShrink: 1 },
  small: { fontSize: 42, lineHeight: 50 },
  label: { fontSize: font.body, fontWeight: '600', color: colors.bandText },
  slot: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, backgroundColor: colors.bandPanelRaised },
  summary: { ...tabular, fontSize: font.small, color: colors.bandText, fontWeight: '600' },
  notice: { backgroundColor: colors.surface, paddingHorizontal: spacing.sm },
}));
