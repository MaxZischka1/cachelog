import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { today } from '../../core/plan';
import { PIN_KINDS, pinLabel } from '../../core/tally';
import type { ID, PinEntry, PinKind } from '../../core/types';
import { useUserLocation } from '../../map';
import { showError } from '../alerts';
import { Button } from '../Button';
import { useLogWriter } from '../hooks/useLogWriter';
import { TextField } from '../NumberField';
import { pinNeedsWords } from '../pinKinds';
import { Sheet } from '../Sheet';
import type { Undoable } from '../UndoToast';
import { colors, font, radii, spacing } from '../theme';

const ICONS: Record<PinKind, React.ComponentProps<typeof Ionicons>['name']> = {
  hazard: 'warning',
  'cache-low': 'trending-down',
  'need-trees': 'leaf',
  unplantable: 'close-circle',
  access: 'trail-sign',
  done: 'checkmark-done',
  question: 'help-circle',
  note: 'create',
};

/**
 * Flag the spot you're standing on: open, tap what it is, done. Only "Question" and "Note" stop to
 * ask for words. GPS runs only while this sheet is open.
 */
export function QuickPinSheet({
  visible,
  blockId,
  onClose,
  onSaved,
}: {
  visible: boolean;
  blockId: ID | undefined;
  onClose: () => void;
  onSaved: (undoable: Undoable) => void;
}) {
  return (
    <Sheet visible={visible} title="Flag this spot" onClose={onClose}>
      {visible && blockId ? <Body blockId={blockId} onClose={onClose} onSaved={onSaved} /> : null}
    </Sheet>
  );
}

function Body({ blockId, onClose, onSaved }: { blockId: ID; onClose: () => void; onSaved: (u: Undoable) => void }) {
  const loc = useUserLocation();
  const { add, voidIt } = useLogWriter(blockId, today());
  const [choice, setChoice] = useState<{ kind: PinKind; note?: string; ready: boolean } | null>(null);
  const [note, setNote] = useState('');
  const saving = useRef(false);

  // Save as soon as both the kind and a GPS fix are in, whichever arrives last.
  useEffect(() => {
    if (!choice?.ready || !loc.position || saving.current) return;
    saving.current = true;
    const accuracy = loc.accuracyM ? ` (±${Math.round(loc.accuracyM)} m)` : '';
    add('pin', { kind: choice.kind, position: loc.position, note: choice.note })
      .then((entry: PinEntry) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onSaved({
          id: entry.id,
          text: `${pinLabel(entry.kind)} pin saved on this phone${accuracy}`,
          undo: () => void voidIt(entry, 'Undone right after pinning').catch((e) => showError('Could not undo', e)),
        });
        onClose();
      })
      .catch((e) => {
        saving.current = false;
        setChoice(null);
        showError('Could not save the pin', e);
      });
  }, [choice, loc.position, loc.accuracyM, add, voidIt, onClose, onSaved]);

  const onMap = (kind: PinKind) => {
    onClose();
    router.push({ pathname: '/pins', params: { blockId, place: kind } });
  };

  if (choice && !choice.ready) {
    return (
      <>
        <Text style={styles.status}>{pinLabel(choice.kind)}</Text>
        <TextField label="What should the crew boss know?" value={note} onChangeText={setNote} multiline autoFocus />
        <Button title="Save pin" size="big" disabled={!note.trim()} onPress={() => setChoice({ ...choice, note: note.trim(), ready: true })} />
        <Button title="Back" variant="ghost" onPress={() => setChoice(null)} />
      </>
    );
  }

  if (choice) {
    const denied = loc.permission === 'denied';
    return (
      <>
        <View style={styles.waiting}>
          {denied ? null : <ActivityIndicator color={colors.primary} />}
          <Text style={styles.status}>{denied ? 'Location is off for Cachelog.' : 'Waiting for GPS…'}</Text>
        </View>
        <Text style={styles.help}>Nothing is saved yet.</Text>
        <Button title="Tap the spot on the map" size="big" onPress={() => onMap(choice.kind)} />
        <Button title="Back" variant="ghost" onPress={() => setChoice(null)} />
      </>
    );
  }

  return (
    <>
      <View style={styles.grid}>
        {PIN_KINDS.map((k) => (
          <Pressable
            key={k.kind}
            accessibilityRole="button"
            accessibilityLabel={`${k.label}: ${k.hint}`}
            onPress={() => setChoice({ kind: k.kind, ready: !pinNeedsWords(k.kind) })}
            style={({ pressed }) => [styles.kind, k.kind === 'hazard' && styles.hazard, pressed && styles.pressed]}
          >
            <Ionicons name={ICONS[k.kind]} size={28} color={k.kind === 'hazard' ? colors.danger : colors.text} />
            <Text style={styles.kindText}>{k.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.help}>{loc.position ? 'Saves at your location.' : 'Finding your location…'}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kind: { flexGrow: 1, flexBasis: '45%', minHeight: 92, borderRadius: radii.card, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  hazard: { backgroundColor: colors.dangerBg },
  kindText: { fontSize: font.large, fontWeight: '700', color: colors.text },
  pressed: { opacity: 0.6 },
  waiting: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  status: { fontSize: font.large, fontWeight: '800', color: colors.text },
  help: { fontSize: font.body, color: colors.textMuted },
});
