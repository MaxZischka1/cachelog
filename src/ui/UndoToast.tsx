import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { noticeFor, type Held } from './planter/notice';
import { font, radii, spacing, touch } from './theme';

const UNDO_MS = 12000;

export interface Undoable {
  /** Changes whenever there is something new to say, which restarts the timer. */
  id: string;
  text: string;
  /** Absent when there is nothing to take back. */
  undo?: () => void;
}

/**
 * "Done, undo?". Mistakes are undone, never confirmed up front. Floats at the bottom of a screen,
 * or with `inline` fills the space its parent gives it, so it covers nothing.
 */
export function UndoToast({ item, held = null, inline, onDone }: { item: Undoable | null; held?: Held | null; inline?: boolean; onDone: () => void }) {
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

  const notice = noticeFor(item ? { id: item.id, text: item.text, canUndo: !!item.undo } : null, held);
  if (!notice) return null;
  return (
    <View style={[styles.toast, inline ? styles.inline : styles.floating, notice.held && styles.held]} accessibilityLiveRegion={notice.held ? 'assertive' : 'polite'}>
      {inline ? null : <Ionicons name={notice.held ? 'hand-left' : 'checkmark-circle'} size={22} color={notice.held ? colors.warning : colors.ok} />}
      <Text style={[styles.text, inline && styles.textInline]} numberOfLines={inline ? 4 : 2} maxFontSizeMultiplier={inline ? 1.2 : undefined}>
        {notice.text}
      </Text>
      {notice.canUndo ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            item?.undo?.();
            done.current();
          }}
          hitSlop={10}
          style={[styles.btn, inline && styles.btnInline]}
        >
          <Text style={styles.undo} maxFontSizeMultiplier={1.2}>Undo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  toast: {
    minHeight: touch.min,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
  },
  floating: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  inline: { flex: 1, alignSelf: 'stretch', gap: 0, paddingLeft: spacing.md, borderWidth: 1.5, borderColor: colors.border },
  held: { backgroundColor: colors.warningBg, borderColor: colors.warning },
  text: { flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text },
  textInline: { fontSize: font.small, lineHeight: 18 },
  btn: { height: touch.min, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  btnInline: { height: undefined, alignSelf: 'stretch', minWidth: 64, alignItems: 'center', paddingHorizontal: spacing.md },
  undo: { fontSize: font.body, fontWeight: '800', color: colors.primaryInk },
}));
