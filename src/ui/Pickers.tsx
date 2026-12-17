import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { font, radii, radius, spacing, touch } from './theme';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
}

/** Wrapping big chips; pick one. `allowNone` adds a "None" chip that yields undefined. */
export function ChipPicker<T extends string>({
  options,
  value,
  onChange,
  allowNone,
  noneLabel = 'None',
}: {
  options: ChoiceOption<T>[];
  value: T | undefined;
  onChange: (v: T | undefined) => void;
  allowNone?: boolean;
  noneLabel?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.chips}>
      {allowNone ? <Chip label={noneLabel} selected={value === undefined} onPress={() => onChange(undefined)} /> : null}
      {options.map((o) => (
        <Chip key={o.value} label={o.label} sublabel={o.sublabel} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

export function Chip({ label, sublabel, selected, onPress }: { label: string; sublabel?: string; selected?: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      {/* Selected is the one fill used everywhere, plus a check, so it never rests on colour alone. */}
      <View style={styles.chipRow}>
        {selected ? <Ionicons name="checkmark" size={18} color={colors.primaryText} /> : null}
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
      </View>
      {sublabel ? <Text style={[styles.chipSub, selected && styles.chipTextSelected]}>{sublabel}</Text> : null}
    </Pressable>
  );
}

/** Pick one of a few options that need an explanation: a grouped list, check on the chosen row. */
export function ChoiceList<T extends string>({ options, value, onChange }: { options: ChoiceOption<T>[]; value: T | undefined; onChange: (v: T) => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.group}>
      {options.map((o, i) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={o.sublabel ? `${o.label}, ${o.sublabel}` : o.label}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => [styles.choice, i > 0 && styles.choiceRule, pressed && styles.choicePressed]}
          >
            <View style={styles.choiceTexts}>
              <Text style={[styles.choiceLabel, sel && styles.choiceLabelSelected]}>{o.label}</Text>
              {o.sublabel ? <Text style={styles.choiceSub}>{o.sublabel}</Text> : null}
            </View>
            <Ionicons name={sel ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={sel ? colors.primaryInk : colors.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tick any number of rows. A check mark shows the choice, never fill colour alone. */
export function CheckList({ options, checked, onToggle }: { options: ChoiceOption<string>[]; checked: (value: string) => boolean; onToggle: (value: string) => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.group}>
      {options.map((o, i) => {
        const on = checked(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.sublabel ? `${o.label}, ${o.sublabel}` : o.label}
            onPress={() => onToggle(o.value)}
            style={({ pressed }) => [styles.choice, i > 0 && styles.choiceRule, pressed && styles.choicePressed]}
          >
            <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={on ? colors.primaryInk : colors.textMuted} />
            <View style={styles.choiceTexts}>
              <Text style={[styles.choiceLabel, on && styles.choiceLabelSelected]}>{o.label}</Text>
              {o.sublabel ? <Text style={styles.choiceSub}>{o.sublabel}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Full-width segmented control (tabs inside a screen). */
export function Segmented<T extends string>({ options, value, onChange }: { options: ChoiceOption<T>[]; value: T; onChange: (v: T) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, sel && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, sel && styles.chipTextSelected]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: touch.min,
    minWidth: 72,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primaryInk },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipText: { fontSize: font.body, fontWeight: '700', color: colors.text },
  chipSub: { fontSize: font.small, color: colors.textMuted },
  chipTextSelected: { color: colors.primaryText },
  pressed: { opacity: 0.6 },
  group: { borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.md },
  choiceRule: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  choicePressed: { backgroundColor: colors.surfaceRaised },
  choiceTexts: { flex: 1, gap: 2 },
  choiceLabel: { fontSize: font.body, fontWeight: '600', color: colors.text },
  choiceLabelSelected: { fontWeight: '700' },
  choiceSub: { fontSize: font.small, color: colors.textMuted },
  segmented: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radius, overflow: 'hidden' },
  segment: { flex: 1, minHeight: touch.min, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  segmentSelected: { backgroundColor: colors.primary },
  segmentText: { fontSize: font.body, fontWeight: '700', color: colors.text },
}));
