import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useColors } from '../appearance';
import { radii, spacing, tabular, touch, typo } from '../theme';
import { padPress, type PadKey } from './numberPad';

const ROWS: PadKey[][] = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['clear', '0', 'back']];

/** Glove-sized digits for a tree count, so planters never need the phone's small keyboard. */
export function NumberPad({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={styles.pad}>
      {ROWS.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map(key => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={key === 'back' ? 'Delete last digit' : key === 'clear' ? 'Clear' : key}
              disabled={(key === 'back' || key === 'clear') && !value}
              onPress={() => onChange(padPress(value, key))}
              style={({ pressed }) => [styles.key, key.length > 1 && styles.quiet, pressed && styles.pressed]}
            >
              {key === 'back' ? <Ionicons name="backspace-outline" size={28} color={value ? colors.text : colors.textFaint} />
                : <Text style={[styles.digit, key === 'clear' && styles.clear, key === 'clear' && !value && { color: colors.textFaint }]}>
                    {key === 'clear' ? 'Clear' : key}
                  </Text>}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  pad: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: { flex: 1, minHeight: touch.big, borderRadius: radii.control, backgroundColor: c.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  quiet: { backgroundColor: c.bg, borderWidth: 1, borderColor: c.borderLight },
  pressed: { opacity: 0.6 },
  digit: { ...typo.largeTitle, ...tabular, color: c.text },
  clear: { ...typo.headline, color: c.text },
}));
