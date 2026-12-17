import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from './appearance';
import { spacing } from './theme';
import { UndoToast, type Undoable } from './UndoToast';

/**
 * A short "done" line at the bottom of the screen, in place of an OK pop-up that stops the flow
 * ("Tally saved", "Plan imported"). Pass `undo` where the step can be taken back.
 */
type Listener = (t: Undoable | null) => void;
let listener: Listener | null = null;
let seq = 0;

export function showToast(text: string, undo?: () => void) {
  listener?.({ id: `toast${++seq}`, text, undo });
}

/** Mounted once at the root; shows the latest toast over whatever screen is open. */
export function ToastHost() {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [item, setItem] = useState<Undoable | null>(null);
  useEffect(() => {
    listener = setItem;
    return () => {
      if (listener === setItem) listener = null;
    };
  }, []);
  if (!item) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(bottom, spacing.lg) + 72 }]}>
      <UndoToast item={item} onDone={() => setItem(null)} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { position: 'absolute', left: 0, right: 0, height: 80 },
}));
