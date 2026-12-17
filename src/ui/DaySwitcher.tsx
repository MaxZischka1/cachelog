import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { today } from '../core/plan';
import type { DayString } from '../core/types';
import { fmtDay, shiftDay } from './format';
import { makeStyles, useColors } from './appearance';
import { font, radii, spacing, touch, typo } from './theme';

/** Day picker with chevron buttons. The next-day chevron fades out on today, so it never looks pressable. */
export function DaySwitcher({ day, onChange }: { day: DayString; onChange: (d: DayString) => void }) {
  const styles = useStyles();
  const colors = useColors();
  const isToday = day === today();
  const arrow = (dir: -1 | 1, label: string, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onChange(shiftDay(day, dir))}
      style={({ pressed }) => [styles.btn, disabled && styles.btnOff, pressed && styles.pressed]}
    >
      <Ionicons name={dir < 0 ? 'chevron-back' : 'chevron-forward'} size={28} color={disabled ? colors.textFaint : colors.text} />
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {arrow(-1, 'Previous day')}
      <View style={styles.mid}>
        <Text style={styles.day}>{fmtDay(day)}</Text>
        {isToday ? <Text style={styles.sub}>Today</Text> : <Text style={styles.link} onPress={() => onChange(today())}>Back to today</Text>}
      </View>
      {arrow(1, 'Next day', isToday)}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  btn: {
    width: touch.min, height: touch.min, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  btnOff: { borderColor: 'transparent', backgroundColor: 'transparent' },
  pressed: { opacity: 0.6 },
  mid: { flex: 1, alignItems: 'center' },
  day: { ...typo.headline, color: colors.text },
  sub: { fontSize: font.small, color: colors.textMuted },
  link: { fontSize: font.body, color: colors.primaryInk, fontWeight: '700', paddingVertical: 4 },
}));
