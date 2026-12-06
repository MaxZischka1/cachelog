import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { newId, polygonAreaHa } from '../../core/plan';
import type { ID, PlanContent } from '../../core/types';
import { confirm, showError } from '../alerts';
import { Button } from '../Button';
import { fmtHa } from '../format';
import { TextField } from '../NumberField';
import { Chip, ChipPicker } from '../Pickers';
import { removePlanter, setAssignment, upsertPlanter } from '../planEdits';
import { Sheet } from '../Sheet';
import { makeStyles } from '../appearance';
import { font, spacing } from '../theme';
import { addPlanters, assignPiece, parseNames, togglePlanterOnCache, togglePlanterOnPiece } from './crewEdits';

type Edit = (fn: (c: PlanContent) => PlanContent) => Promise<void>;

export type CrewTarget = { type: 'piece' | 'cache'; id: ID };

const run = (onEdit: Edit, fn: (c: PlanContent) => PlanContent) => onEdit(fn).catch((e) => showError('Could not save the change', e));

/** One field that takes a single name or a whole pasted list. */
export function AddPlanters({ content, onAdd }: { content: PlanContent; onAdd: (fn: (c: PlanContent) => PlanContent, added: ID[]) => void }) {
  const styles = useStyles();
  const [text, setText] = useState('');
  const names = parseNames(text);
  const add = () => {
    if (!names.length) return;
    const ids: ID[] = [];
    const fn = addPlanters(names, newId);
    const before = new Set(content.planters.map((p) => p.id));
    const next = fn(content);
    for (const p of next.planters) if (!before.has(p.id)) ids.push(p.id);
    if (!ids.length) {
      showError('Name already used', 'That name is already on the crew list. Add a last initial to tell them apart.');
      return;
    }
    setText('');
    // Apply the exact planters computed above, so their ids match the ones reported.
    onAdd((c) => next.planters.filter((p) => ids.includes(p.id)).reduce((plan, p) => upsertPlanter(p)(plan), c), ids);
  };
  return (
    <View style={styles.addRow}>
      <TextField style={styles.flex} value={text} onChangeText={setText} placeholder="Names, separated by commas" onSubmitEditing={add} returnKeyType="done" autoCapitalize="words" autoCorrect={false} />
      <Button title={names.length > 1 ? `Add ${names.length}` : 'Add'} onPress={add} disabled={!names.length} />
    </View>
  );
}

/** Tap names to put them on a piece or a cache. Every tap saves to the draft. */
export function AssignSheet({ target, content, onEdit, onClose }: { target: CrewTarget | null; content: PlanContent; onEdit: Edit; onClose: () => void }) {
  const styles = useStyles();
  const piece = target?.type === 'piece' ? content.pieces.find((p) => p.id === target.id) : undefined;
  const cache = target?.type === 'cache' ? content.caches.find((c) => c.id === target.id) : undefined;
  const name = piece?.name ?? cache?.name ?? '';
  return (
    <Sheet visible={!!target} title={`Who's on ${name}?`} onClose={onClose} actions={<Button title="Done" size="big" onPress={onClose} />}>
      <View style={styles.chips}>
        {content.planters.map((p) => {
          const a = content.assignments.find((x) => x.planterId === p.id);
          const selected = !!target && (target.type === 'piece' ? a?.pieceId === target.id : a?.cacheId === target.id);
          const elsewhere = selected
            ? undefined
            : target?.type === 'piece'
              ? content.pieces.find((x) => x.id === a?.pieceId)?.name
              : content.caches.find((x) => x.id === a?.cacheId)?.name;
          return (
            <Chip
              key={p.id}
              label={p.name}
              sublabel={elsewhere}
              selected={selected}
              onPress={() => target && void run(onEdit, (target.type === 'piece' ? togglePlanterOnPiece : togglePlanterOnCache)(p.id, target.id))}
            />
          );
        })}
      </View>
      {target ? (
        <AddPlanters
          content={content}
          onAdd={(fn, added) =>
            void run(onEdit, (c) =>
              added.reduce((plan, id) => (target.type === 'piece' ? assignPiece(id, target.id) : togglePlanterOnCache(id, target.id))(plan), fn(c)),
            )
          }
        />
      ) : null}
    </Sheet>
  );
}

/** One planter's piece and cache, plus rename and remove. */
export function PlanterSheet({ planterId, content, onEdit, onClose }: { planterId: ID | null; content: PlanContent; onEdit: Edit; onClose: () => void }) {
  const styles = useStyles();
  const planter = content.planters.find((p) => p.id === planterId);
  const a = content.assignments.find((x) => x.planterId === planterId);
  /** What is being typed, tied to the planter it was typed for. */
  const [typed, setTyped] = useState<{ id: ID; text: string }>();
  const name = typed && typed.id === planterId ? typed.text : planter?.name ?? '';

  const rename = () => {
    const next = name.trim();
    if (!planter || !next || next === planter.name) return;
    if (content.planters.some((p) => p.id !== planter.id && p.name.toLowerCase() === next.toLowerCase())) {
      showError('Name already used', 'Add a last initial to tell them apart.');
      setTyped(undefined);
      return;
    }
    void run(onEdit, upsertPlanter({ ...planter, name: next }));
  };
  // Closing while the name field has focus must not lose what was typed.
  const close = () => {
    rename();
    setTyped(undefined);
    onClose();
  };

  return (
    <Sheet visible={!!planter} title={planter?.name ?? ''} onClose={close} actions={<Button title="Done" size="big" onPress={close} />}>
      {planter ? (
        <>
          <Text style={styles.label}>Piece</Text>
          <ChipPicker
            options={content.pieces.map((p) => ({ value: p.id, label: p.name, sublabel: fmtHa(polygonAreaHa(p.polygon)) }))}
            value={a?.pieceId}
            allowNone
            noneLabel="No piece"
            onChange={(pieceId) => void run(onEdit, assignPiece(planter.id, pieceId))}
          />
          <Text style={styles.label}>Cache</Text>
          <ChipPicker
            options={content.caches.map((c) => ({ value: c.id, label: c.name }))}
            value={a?.cacheId}
            allowNone
            noneLabel="No cache"
            onChange={(cacheId) => void run(onEdit, setAssignment(planter.id, a?.pieceId, cacheId))}
          />
          <TextField label="Name" value={name} onChangeText={(text) => setTyped({ id: planter.id, text })} onBlur={rename} onSubmitEditing={rename} returnKeyType="done" autoCapitalize="words" />
          <Button
            title={`Remove ${planter.name} from the crew`}
            variant="ghost"
            onPress={async () => {
              if (!(await confirm(`Remove ${planter.name}?`, 'They will be taken off the plan when you publish.', 'Remove', true))) return;
              onClose();
              void run(onEdit, removePlanter(planter.id));
            }}
          />
        </>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1 },
  addRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { fontSize: font.body, fontWeight: '700', color: colors.text },
}));
