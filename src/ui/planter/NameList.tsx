import React, { useState } from 'react';
import { Button } from '../Button';
import { TextField } from '../NumberField';
import { Muted } from '../Section';
import type { ID, Planter } from '../../core/types';
import { filterByName, needsSearch, sortByName } from './names';

/** The crew as big buttons, A-Z, with a search field for long rosters. */
export function NameList({ planters, selectedId, onPick }: { planters: readonly Planter[]; selectedId?: ID; onPick: (id: ID) => void }) {
  const [query, setQuery] = useState('');
  const searchable = needsSearch(planters.length);
  const shown = filterByName(sortByName(planters), searchable ? query : '');
  return (
    <>
      {searchable ? (
        <TextField value={query} onChangeText={setQuery} placeholder="Search names" accessibilityLabel="Search names" autoCorrect={false} autoCapitalize="words" returnKeyType="search" />
      ) : null}
      {shown.map((p) => (
        <Button key={p.id} title={p.name} size="big" variant={p.id === selectedId ? 'primary' : 'secondary'} onPress={() => onPick(p.id)} />
      ))}
      {searchable && shown.length === 0 ? <Muted>No name matches “{query.trim()}”.</Muted> : null}
    </>
  );
}
