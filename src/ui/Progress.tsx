import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from './appearance';
import { font, radii, spacing } from './theme';
import { useTaskStatus } from './taskProgress';

const SLIDE_MS = 1100;

/**
 * A slim bar and one honest line. `fraction` 0 to 1 when the work knows how far along it is;
 * leave it out and the bar slides, on the native thread, so it keeps moving while the JS thread
 * is busy with the work itself.
 */
export function Progress({ label, fraction }: { label: string; fraction?: number }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;
  const known = fraction !== undefined;
  useEffect(() => {
    if (known) return;
    slide.setValue(0);
    const loop = Animated.loop(Animated.timing(slide, { toValue: 1, duration: SLIDE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [known, slide]);

  const chunk = Math.max(width * 0.35, 1);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={known ? { min: 0, max: 100, now: Math.round(fraction * 100) } : undefined}>
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
      <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {known ? (
          <View style={[styles.fill, { width: `${Math.round(Math.max(0.04, Math.min(1, fraction)) * 100)}%` }]} />
        ) : (
          <Animated.View style={[styles.fill, { width: chunk, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-chunk, width] }) }] }]} />
        )}
      </View>
    </View>
  );
}

/**
 * The status of whatever slow job is running (opening a map, restoring a backup, making a file),
 * pinned to the top so it shows on any screen. It never takes a tap.
 */
export function TaskBanner() {
  const status = useTaskStatus();
  const styles = useStyles();
  const top = useSafeAreaInsets().top;
  if (!status) return null;
  return (
    <View pointerEvents="none" style={[styles.banner, { top: top + spacing.xs }]} accessibilityLiveRegion="polite">
      <Progress label={status.label} fraction={status.fraction} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  banner: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    zIndex: 100,
    elevation: 8,
  },
  label: { fontSize: font.small, fontWeight: '700', color: colors.text, marginBottom: 6 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.borderLight, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
}));
