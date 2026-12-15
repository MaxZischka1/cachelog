import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Muted } from '../Section';
import type { ID, Planter } from '../../core/types';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, touch } from '../theme';
import { filterByName, needsSearch, sortByName } from './names';

/**
 * The crew as one grouped list, A-Z: names left-aligned in 64 pt rows with hairline separators, a
 * search field above it for long rosters. The picked name carries a check, so selection never
 * depends on colour alone.
 */
export function NameList({ planters, selectedId, onPick }: { planters: readonly Planter[]; selectedId?: ID; onPick: (id: ID) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [query, setQuery] = useState('');
  const searchable = needsSearch(planters.length);
  const shown = filterByName(sortByName(planters), searchable ? query : '');
  return (
    <>
      {searchable ? (
        <View style={styles.search}>
          <Ionicons name="search" size={20} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search names"
            placeholderTextColor={colors.textFaint}
            accessibilityLabel="Search names"
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="search"
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={12} style={styles.clear}>
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {shown.length > 0 ? (
        <View style={styles.group}>
          {shown.map((p, i) => {
            const selected = p.id === selectedId;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={p.name}
                accessibilityState={{ selected }}
                onPress={() => onPick(p.id)}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowRule, pressed && styles.pressed]}
              >
                <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
                  {p.name}
                </Text>
                {selected ? <Ionicons name="checkmark" size={24} color={colors.primaryInk} /> : <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {searchable && shown.length === 0 ? <Muted>No name matches “{query.trim()}”.</Muted> : null}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, minWidth: 0, alignSelf: 'stretch', fontSize: font.body, color: colors.text, paddingVertical: spacing.sm },
  clear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  group: {
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
  },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  pressed: { backgroundColor: colors.surfaceRaised },
  name: { flex: 1, fontSize: font.large, fontWeight: '600', color: colors.text },
  nameSelected: { fontWeight: '800' },
}));
