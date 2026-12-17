import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { today } from '../../core/plan';
import { PIN_KINDS, pinLabel } from '../../core/tally';
import type { ID, PinEntry, PinKind } from '../../core/types';
import { useUserLocation } from '../../map';
import { showError } from '../alerts';
import { Button } from '../Button';
import { useLogWriter } from '../hooks/useLogWriter';
import { TextField } from '../NumberField';
import { pinFixOk } from '../pinFix';
import { pinNeedsWords } from '../pinKinds';
import { Sheet } from '../Sheet';
import type { Undoable } from '../UndoToast';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, typo } from '../theme';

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
  online = false,
}: {
  visible: boolean;
  blockId: ID | undefined;
  onClose: () => void;
  onSaved: (undoable: Undoable) => void;
  /** The block syncs online, so the pin reaches the crew boss without a radio or file. */
  online?: boolean;
}) {
  return (
    <Sheet visible={visible} title="Flag this spot" onClose={onClose}>
      {visible && blockId ? <Body blockId={blockId} onClose={onClose} onSaved={onSaved} online={online} /> : null}
    </Sheet>
  );
}

function Body({ blockId, onClose, onSaved, online }: { blockId: ID; onClose: () => void; onSaved: (u: Undoable) => void; online: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const loc = useUserLocation();
  const { add, voidIt } = useLogWriter(blockId, today());
  const [choice, setChoice] = useState<{ kind: PinKind; note?: string; ready: boolean } | null>(null);
  const [note, setNote] = useState('');
  const saving = useRef(false);
  const [openedAt] = useState(() => Date.now());
  /** The planter looked at a rough or old fix and said to use it. */
  const [anyway, setAnyway] = useState(false);
  const good = pinFixOk(loc, openedAt);

  // Save as soon as both the kind and a GPS fix are in, whichever arrives last.
  useEffect(() => {
    if (!choice?.ready || !loc.position || !(good || anyway) || saving.current) return;
    saving.current = true;
    const accuracy = loc.accuracyM ? ` (±${Math.round(loc.accuracyM)} m)` : '';
    add('pin', { kind: choice.kind, position: loc.position, note: choice.note })
      .then((entry: PinEntry) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onSaved({
          id: entry.id,
          text: online
            ? `${pinLabel(entry.kind)} flag saved${accuracy}. Your crew boss will see it.`
            : `${pinLabel(entry.kind)} flag saved${accuracy}. Your crew boss sees it when you have signal.`,
          undo: () => void voidIt(entry, 'Undone right after pinning').catch((e) => showError('Could not undo', e)),
        });
        onClose();
      })
      .catch((e) => {
        saving.current = false;
        setChoice(null);
        showError('Could not save the pin', e);
      });
  }, [choice, good, anyway, loc.position, loc.accuracyM, add, voidIt, onClose, onSaved, online]);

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
    const old = loc.timestamp != null && loc.timestamp < openedAt - 10_000;
    const rough = loc.position
      ? `${old ? 'Only an old GPS fix' : 'GPS is rough'}${loc.accuracyM ? `: ±${Math.round(loc.accuracyM)} m` : ''}`
      : 'Waiting for GPS…';
    return (
      <>
        <View style={styles.waiting}>
          {denied ? null : <ActivityIndicator color={colors.primaryInk} />}
          <Text style={styles.status}>{denied ? 'Location is off for Flagline.' : rough}</Text>
        </View>
        <Text style={styles.help}>Nothing is saved yet.{denied ? '' : ' It saves by itself when GPS is good.'}</Text>
        {loc.position && !denied ? <Button title="Save here anyway" size="big" variant="secondary" onPress={() => setAnyway(true)} /> : null}
        <Button title="Tap the spot on the map" size="big" onPress={() => onMap(choice.kind)} />
        <Button title="Back" variant="ghost" onPress={() => { setChoice(null); setAnyway(false); }} />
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
            <Text style={styles.kindHint} numberOfLines={2}>{k.hint}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.help}>{good ? 'Saves at your location.' : 'Finding your location…'}</Text>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kind: { flexGrow: 1, flexBasis: '45%', minHeight: 92, borderRadius: radii.card, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  hazard: { backgroundColor: colors.dangerBg },
  kindText: { fontSize: font.large, fontWeight: '700', color: colors.text },
  kindHint: { ...typo.caption, color: colors.textMuted, textAlign: 'center', paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.6 },
  waiting: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  status: { ...typo.headline, color: colors.text },
  help: { fontSize: font.body, color: colors.textMuted },
}));
