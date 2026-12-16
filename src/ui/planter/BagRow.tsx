import React, { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { formatCount } from '../../core/tally';
import type { BagUpEntry } from '../../core/types';
import { makeStyles } from '../appearance';
import { fmtTime } from '../format';
import { font, spacing, tabular, touch } from '../theme';

/**
 * One line of today's bag-ups. Compared by what it shows, not by object identity, because every
 * reload of the log hands back fresh objects: a day with sixty rows must not redraw sixty rows
 * for each tap.
 */
export const BagRow = memo(
  function BagRow({ entry, voided, cacheName, onVoid }: { entry: BagUpEntry; voided: boolean; cacheName: string; onVoid: (entry: BagUpEntry) => void }) {
    const styles = useStyles();
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityHint={voided ? undefined : 'Void this bag-up'}
        disabled={voided}
        onPress={() => onVoid(entry)}
        style={styles.row}
      >
        <Text style={styles.rowTime}>{fmtTime(entry.createdAt)}</Text>
        <Text style={[styles.rowText, voided && styles.rowVoid]} numberOfLines={1}>
          +{entry.trees.map((t) => `${formatCount(t.count)} ${t.species}`).join(', ')}
        </Text>
        {voided ? <Text style={styles.voidTag}>VOID</Text> : <Text style={styles.rowCache} numberOfLines={2}>{cacheName}</Text>}
      </Pressable>
    );
  },
  (a, b) => a.entry.id === b.entry.id && a.voided === b.voided && a.cacheName === b.cacheName && a.onVoid === b.onVoid,
);

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: touch.min, gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator },
  rowTime: { width: 72, fontSize: font.small, color: colors.textMuted, ...tabular },
  rowText: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text, ...tabular },
  rowVoid: { textDecorationLine: 'line-through', color: colors.textFaint },
  rowCache: { maxWidth: '40%', fontSize: font.small, color: colors.textMuted },
  voidTag: { fontSize: 12, fontWeight: '800', color: colors.danger, letterSpacing: 1 },
}));
