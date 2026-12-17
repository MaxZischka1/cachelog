import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles } from './appearance';
import { font, spacing, touch } from './theme';

/** One line of explanation is enough on a settings screen; the details wait behind "Learn more". */
export function LearnMore({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      {open ? children : null}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.btn}>
        <Text style={styles.text}>{open ? 'Show less' : 'Learn more'}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: spacing.xs },
  btn: { minHeight: touch.min, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontSize: font.body, fontWeight: '700', color: colors.primaryInk },
}));
