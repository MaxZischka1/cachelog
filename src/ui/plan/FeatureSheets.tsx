import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { polygonAreaHa } from '../../core/plan';
import type { Cache, Hazard, Piece, SpeciesCount } from '../../core/types';
import { Button } from '../Button';
import { fmtHa, spacingFor } from '../format';
import { NumberField, TextField } from '../NumberField';
import { Chip } from '../Pickers';
import { Sheet } from '../Sheet';
import { cleanCounts, SpeciesCountsEditor } from '../SpeciesCountsEditor';
import { makeStyles } from '../appearance';
import { font, spacing } from '../theme';

interface SheetBase<T> {
  value: T | null;
  isNew: boolean;
  onSave: (v: T) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function CacheSheet({ value, isNew, onSave, onDelete, onClose, speciesOptions }: SheetBase<Cache> & { speciesOptions: string[] }) {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [trees, setTrees] = useState<SpeciesCount[]>([]);
  const [notes, setNotes] = useState('');
  useEffect(() => {
    if (!value) return;
    setName(value.name);
    setTrees(value.trees.length > 0 ? value.trees : speciesOptions.slice(0, 1).map((s) => ({ species: s, count: 0 })));
    setNotes(value.notes ?? '');
    // Reset only when a different feature is opened; speciesOptions is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <Sheet
      half
      hideClose
      visible={!!value}
      title={isNew ? 'New cache' : `Edit ${value?.name ?? 'cache'}`}
      onClose={onClose}
      actions={
        <>
          <Button
            title={isNew ? 'Add cache' : 'Save cache'}
            disabled={!name.trim()}
            onPress={() => value && onSave({ ...value, name: name.trim(), trees: cleanCounts(trees), notes: notes.trim() || undefined })}
          />
          {!isNew ? <Button title="Delete cache" variant="remove" onPress={onDelete} /> : null}
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }
    >
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Cache 1" />
      <Text style={styles.label}>Trees at this cache</Text>
      <SpeciesCountsEditor value={trees} onChange={setTrees} speciesOptions={speciesOptions} />
      <TextField label="Notes" value={notes} onChangeText={setNotes} placeholder="e.g. under the tarp by the landing" multiline />
    </Sheet>
  );
}

export function PieceSheet({ value, isNew, onSave, onDelete, onClose, speciesOptions }: SheetBase<Piece> & { speciesOptions: string[] }) {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [density, setDensity] = useState<number | undefined>();
  const [spacingM, setSpacingM] = useState<number | undefined>();
  const [species, setSpecies] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  useEffect(() => {
    if (!value) return;
    setName(value.name);
    setDensity(value.prescription?.densityPerHa);
    setSpacingM(value.prescription?.spacingM);
    setSpecies(value.prescription?.species ?? []);
    setNotes(value.notes ?? '');
  }, [value]);

  const toggle = (s: string) => setSpecies((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  const area = value && value.polygon.length >= 3 ? polygonAreaHa(value.polygon) : 0;

  const build = (): Piece | null => {
    if (!value) return null;
    // Spacing follows from density, so only density is asked. A stored spacing is kept until density changes.
    const rx = { densityPerHa: density, spacingM: density === value.prescription?.densityPerHa ? spacingM : undefined, species: species.length ? species : undefined };
    const hasRx = rx.densityPerHa !== undefined || rx.spacingM !== undefined || rx.species !== undefined;
    return { ...value, name: name.trim(), prescription: hasRx ? stripUndefined(rx) : undefined, notes: notes.trim() || undefined };
  };

  return (
    <Sheet
      half
      hideClose
      visible={!!value}
      title={isNew ? 'New piece' : `Edit ${value?.name ?? 'piece'}`}
      onClose={onClose}
      actions={
        <>
          <Button
            title={isNew ? 'Add piece' : 'Save piece'}
            disabled={!name.trim()}
            onPress={() => {
              const p = build();
              if (p) onSave(p);
            }}
          />
          {!isNew ? <Button title="Delete piece" variant="remove" onPress={onDelete} /> : null}
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }
    >
      <Text style={styles.area}>Area: {fmtHa(area)}</Text>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Piece 1" />
      <TextField label="Note for the crew" value={notes} onChangeText={setNotes} placeholder="e.g. heavy slash on the north edge" multiline />
      <Text style={styles.label}>Prescription</Text>
      <NumberField label="Density" suffix="trees/ha" value={density} onChange={setDensity} />
      {density ? <Text style={styles.hint}>About {spacingFor(density)} m between trees</Text> : null}
      {speciesOptions.length > 0 ? (
        <>
          <Text style={styles.label}>Species</Text>
          <View style={styles.chips}>
            {speciesOptions.map((s) => (
              <Chip key={s} label={s} selected={species.includes(s)} onPress={() => toggle(s)} />
            ))}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

/**
 * The note on a piece or cache, written straight after drawing it or from its panel on the map.
 * Planters see it with their assignment.
 */
export function NoteSheet({ target, onSave, onClose }: { target: { title: string; note?: string; isNew?: boolean } | null; onSave: (note: string | undefined) => void; onClose: () => void }) {
  const [note, setNote] = useState('');
  useEffect(() => {
    if (target) setNote(target.note ?? '');
  }, [target]);
  const had = !!target?.note;
  return (
    <Sheet
      visible={!!target}
      half
      hideClose
      title={target ? `Note for ${target.title}` : 'Note'}
      onClose={onClose}
      actions={
        <>
          <Button title="Save note" disabled={!note.trim() && !had} onPress={() => onSave(note.trim() || undefined)} />
          <Button title={target?.isNew ? 'Skip' : 'Cancel'} variant="ghost" onPress={onClose} />
        </>
      }
    >
      <TextField
        label="What should the crew know?"
        value={note}
        onChangeText={setNote}
        placeholder="e.g. wet ground along the creek, plant to the road edge"
        multiline
        autoFocus
      />
    </Sheet>
  );
}

const HAZARD_PRESETS = ['Wasp nest', 'Cliff', 'Bear sign', 'Washout', 'Steep slope', 'Deep slash'];
const HAZARD_AREA_PRESETS = ['No plant', 'Wet ground', 'Riparian buffer', 'Steep slope', 'Wasps', 'Heavy slash', 'Cliff band', 'Washout'];

export function HazardSheet({ value, isNew, onSave, onDelete, onClose }: SheetBase<Hazard>) {
  const styles = useStyles();
  const [note, setNote] = useState('');
  useEffect(() => {
    if (value) setNote(value.note);
  }, [value]);
  return (
    <Sheet
      half
      hideClose
      visible={!!value}
      title={isNew ? (value?.kind === 'area' ? 'Label this hazard zone' : 'New hazard') : 'Edit hazard'}
      onClose={onClose}
      actions={
        <>
          <Button title={isNew ? 'Add hazard' : 'Save hazard'} disabled={!note.trim()} onPress={() => value && onSave({ ...value, note: note.trim() })} />
          {!isNew ? <Button title="Delete hazard" variant="remove" onPress={onDelete} /> : null}
          <Button title="Cancel" variant="ghost" onPress={onClose} />
        </>
      }
    >
      <View style={styles.chips}>
        {(value?.kind === 'area' ? HAZARD_AREA_PRESETS : HAZARD_PRESETS).map((p) => (
          <Chip key={p} label={p} selected={note === p} onPress={() => setNote(p)} />
        ))}
      </View>
      <TextField label="What is it?" value={note} onChangeText={setNote} placeholder="e.g. wasp nest by the stump" multiline />
    </Sheet>
  );
}

function stripUndefined<T extends object>(o: T): T {
  const out = {} as T;
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

const useStyles = makeStyles((colors) => ({
  label: { fontSize: font.body, fontWeight: '700', color: colors.text },
  area: { fontSize: font.large, fontWeight: '800', color: colors.text },
  hint: { fontSize: font.body, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
