import type { ErrorBoundaryProps } from 'expo-router';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useColors } from './appearance';
import { Button } from './Button';
import { spacing, typo } from './theme';

/**
 * Shown instead of closing the app when a screen throws while drawing. Saved counts, plans and
 * drafts live in SQLite and are untouched; "Try again" redraws from what is saved.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const colors = useColors();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md }}>
      <Text accessibilityRole="header" style={{ ...typo.title3, color: colors.text }}>Something went wrong on this screen</Text>
      <Text style={{ ...typo.body, color: colors.text }}>
        Your saved counts and plans are still on this phone. Try again, and if it keeps happening, send a screenshot of this page to your crew boss or support.
      </Text>
      <View style={{ padding: spacing.md, borderRadius: 8, backgroundColor: colors.surface }}>
        <Text selectable style={{ ...typo.caption, color: colors.textMuted }}>{String(error?.message || error)}</Text>
      </View>
      <Button title="Try again" size="big" onPress={() => { void retry(); }} />
    </ScrollView>
  );
}
