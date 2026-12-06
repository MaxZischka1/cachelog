import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { font, radii, spacing, touch } from './theme';

const UNDO_MS = 12000;

export interface Undoable {
  /** Changes whenever there is something new to undo, which restarts the timer. */
  id: string;
  text: string;
  undo: () => void;
}

/** "Done, undo?" at the bottom of a screen. Mistakes are undone, never confirmed up front. */
export function UndoToast({ item, onDone }: { item: Undoable | null; onDone: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const id = item?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => done.current(), UNDO_MS);
    return () => clearTimeout(timer);
  }, [id]);

  if (!item) return null;
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite">
      <Ionicons name="checkmark-circle" size={22} color={colors.ok} />
      <Text style={styles.text} numberOfLines={2}>
        {item.text}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          item.undo();
          done.current();
        }}
        hitSlop={10}
        style={styles.btn}
      >
        <Text style={styles.undo}>Undo</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.sm,
    minHeight: touch.min,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  text: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text },
  btn: { height: touch.min, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  undo: { fontSize: font.body, fontWeight: '800', color: colors.primaryInk },
}));
