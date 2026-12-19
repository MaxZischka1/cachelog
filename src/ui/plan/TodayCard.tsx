import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { DayProgress } from '../../core/tally';
import type { DayString } from '../../core/types';
import { makeStyles, useColors } from '../appearance';
import { fmtDateTime, fmtDay, fmtInt, fmtTime } from '../format';
import { pinText } from '../pins';
import type { CrewAttention } from './crewAttention';
import { font, radii, spacing, tabular, touch, typo } from '../theme';

const n = (count: number, word: string) => `${fmtInt(count)} ${word}${count === 1 ? '' : 's'}`;

/** The boss's daytime glance. Every figure carries where it came from; online figures are as of the last sync. */
export function TodayCard({ day, progress, attention, online = false, lastSync = '', onPins, onPieces }: {
  day: DayString; progress: DayProgress; attention?: CrewAttention; online?: boolean; lastSync?: string; onPins: () => void; onPieces: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const { bagged, silent, pins, pieces, source, exact } = progress;

  const treesFrom = bagged.newest
    ? `From ${bagged.reporting} of ${n(bagged.roster, 'planter')}${bagged.offList ? ` and ${bagged.offList} not on the list` : ''}, newest bag-up logged ${fmtTime(bagged.newest)}`
    : 'No bag-ups received for today.';

  return (
    <View style={styles.card}>
      <View style={styles.block}>
        <Text style={styles.heading} accessibilityRole="header">Today · {fmtDay(day)}</Text>
        <Text style={styles.source}>{online
          ? `Planter phones send updates online${lastSync ? `, last checked ${lastSync}` : ''}. Radio and shared files add to it.`
          : 'From radio and shared files on this phone'}</Text>
        {exact ? null : <Text style={styles.warning}>No plan for today. Using the crew and pieces from v{source.version} · {fmtDay(source.content.day)}.</Text>}
        <View style={styles.heroRow}>
          <Text style={styles.hero}>{fmtInt(bagged.trees)}</Text>
          <Text style={styles.label}>trees bagged</Text>
        </View>
        <Text style={styles.source}>{treesFrom}</Text>
      </View>

      {attention && (attention.caches > 0 || attention.tallyDiscrepancies > 0) ? (
        <Row
          label="Needs review"
          source={[attention.caches ? n(attention.caches, 'cache') + ' with discrepancies' : '',
            attention.tallyDiscrepancies ? n(attention.tallyDiscrepancies, 'planter') + ' with tally or rate flags' : ''].filter(Boolean).join(' · ')}
          icon="alert-circle-outline" iconColor={colors.warning} onPress={onPieces}
        />
      ) : null}
      {attention && attention.missingTallies > 0 ? (
        <Row label={n(attention.missingTallies, 'planter') + ' not tallied yet'}
          source="Expected during the shift; complete before payroll."
          icon="clipboard-outline" iconColor={colors.textMuted} onPress={onPieces} />
      ) : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [styles.row, styles.divided, pressed && styles.pressed]}>
        <Ionicons name="people-outline" size={24} color={colors.text} />
        <View style={styles.flex}>
          <Text style={styles.label}>
            {bagged.roster === 0 ? 'No planters listed' : `Updates from ${bagged.roster - silent.length} of ${bagged.roster}`}
          </Text>
          {silent.length ? <Text style={styles.source} numberOfLines={expanded ? undefined : 1}>
            Waiting for {silent.map((p) => p.name).join(', ')}
          </Text> : null}
          {expanded ? <Text style={styles.source}>Counts planters whose phones sent a bag-up, pin, piece update or confirmation dated today.</Text> : null}
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>

      <Row
        label={pins.open ? n(pins.open, 'open crew pin') : 'No open crew pins'}
        source={pins.newest ? `${pinText(pins.newest)} · ${pins.newest.author}, ${fmtDateTime(pins.newest.createdAt)}` : ''}
        icon="flag"
        iconColor={pins.open ? colors.warning : colors.primaryInk}
        onPress={onPins}
      />
      <Row
        label={pieces.total ? `${pieces.done} of ${n(pieces.total, 'piece')} marked done` : 'No pieces on this plan'}
        source={pieces.lastMark ? `Latest piece mark ${fmtDateTime(pieces.lastMark.createdAt)} by ${pieces.lastMark.author}` : 'No piece marks on this phone yet'}
        icon="checkmark-circle"
        iconColor={colors.primaryInk}
        onPress={onPieces}
      />
    </View>
  );
}

function Row({ label, source, icon, iconColor, onPress }: { label: string; source: string; icon: React.ComponentProps<typeof Ionicons>['name']; iconColor: string; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, styles.divided, pressed && styles.pressed]}>
      <Ionicons name={icon} size={24} color={iconColor} />
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        {source ? <Text style={styles.source} numberOfLines={2}>{source}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg },
  block: { paddingVertical: spacing.md, gap: spacing.xs },
  divided: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, paddingVertical: spacing.sm },
  heading: { ...typo.headline, color: colors.text },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm },
  hero: { ...tabular, fontSize: font.huge, fontWeight: '800', color: colors.text },
  label: { ...typo.label, color: colors.text },
  warning: { ...typo.subhead, color: colors.warning },
  source: { fontSize: font.small, color: colors.textMuted },
  pressed: { opacity: 0.6 },
}));
