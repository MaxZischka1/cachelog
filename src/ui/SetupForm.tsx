import React, { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { newId } from '../core/plan';
import type { DeviceSettings, Role } from '../core/types';
import { useAccount } from './accountContext';
import { attempt } from './alerts';
import { Button } from './Button';
import { TextField } from './NumberField';
import { makeStyles, useColors } from './appearance';
import { radii, spacing, typo } from './theme';

const ROLES: { value: Role; label: string; sublabel: string }[] = [
  { value: 'crew-boss', label: 'Crew boss', sublabel: 'Assign pieces and review tallies' },
  { value: 'planter', label: 'Planter', sublabel: 'Find my cache and log bag-ups' },
];

/** Name + role. Keeps the existing deviceId when editing. */
export function SetupForm({ current, onSaved, save }: { current: DeviceSettings | null; onSaved: (s: DeviceSettings) => void; save: (s: DeviceSettings) => Promise<void> }) {
  const colors = useColors();
  const styles = useStyles();
  const { directory } = useAccount();
  const [name, setName] = useState(current?.userName ?? directory?.membership?.name ?? '');
  const [role, setRole] = useState<Role | undefined>(current?.role);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !role || !name.trim()) return;
    setBusy(true);
    const roleChanged = current && current.role !== role;
    const s: DeviceSettings = {
      ...(current ?? {}),
      deviceId: current?.deviceId ?? newId(),
      userName: name.trim(),
      role,
      // A planter id only makes sense for the planter role.
      planterId: role === 'planter' && !roleChanged ? current?.planterId : undefined,
    };
    const ok = await attempt('Could not save settings', () => save(s).then(() => true));
    setBusy(false);
    if (ok) onSaved(s);
  };

  return (
    <>
      <View style={styles.group}>
        <TextField label="Your name" value={name} onChangeText={setName} placeholder="e.g. Jess" autoCapitalize="words" returnKeyType="done" />
        <Text style={styles.help}>Use the name on your crew list.</Text>
      </View>
      <View style={styles.group}>
        <Text style={styles.label}>Your role</Text>
        {ROLES.map(({ value, label, sublabel }) => {
          const selected = value === role;
          return (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              onPress={() => setRole(value)} style={({ pressed }) => [styles.role, selected && styles.active, pressed && styles.pressed]}>
              <Ionicons name={value === 'planter' ? 'leaf-outline' : 'people-outline'} size={26} color={colors.text} />
              <View style={styles.copy}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.help}>{sublabel}</Text>
              </View>
              <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected ? colors.primaryInk : colors.border} />
            </Pressable>
          );
        })}
      </View>
      <Button title={current ? 'Save' : 'Start'} size={current ? 'normal' : 'big'} disabled={!role || !name.trim()} busy={busy} onPress={submit} />
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  group: { gap: spacing.sm },
  role: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, padding: spacing.md, minHeight: 76, borderRadius: radii.control, borderWidth: 1.5, borderColor: colors.border },
  copy: { flex: 1, gap: 3 },
  active: { backgroundColor: colors.primaryMuted, borderColor: colors.primaryInk },
  pressed: { opacity: 0.8 },
  label: { ...typo.label, color: colors.text },
  help: { ...typo.subhead, color: colors.textMuted },
}));
