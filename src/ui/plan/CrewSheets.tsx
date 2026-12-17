import React from 'react';
import { Text, View } from 'react-native';
import { polygonAreaHa } from '../../core/plan';
import type { ID, PlanContent } from '../../core/types';
import { confirm, showError } from '../alerts';
import { Button } from '../Button';
import { fmtHa } from '../format';
import { useAccount } from '../accountContext';
import { Muted, Section } from '../Section';
import { CheckList, Chip, ChipPicker } from '../Pickers';
import { removePlanter, setAssignment } from '../planEdits';
import { Sheet } from '../Sheet';
import { makeStyles } from '../appearance';
import { font, spacing } from '../theme';
import { addMembers, assignPiece, memberLabel, togglePlanterOnCache, togglePlanterOnPiece } from './crewEdits';

type Edit = (fn: (c: PlanContent) => PlanContent) => Promise<void>;

export type CrewTarget = { type: 'piece' | 'cache'; id: ID };

const run = (onEdit: Edit, fn: (c: PlanContent) => PlanContent) => onEdit(fn).catch((e) => showError('Could not save the change', e));

/** Only people assigned to this crew can be added to a plan. */
export function AddPlanters({ content, onAdd }: { content: PlanContent; onAdd: (fn: (c: PlanContent) => PlanContent, added: ID[]) => void }) {
  const styles = useStyles();
  const { members } = useAccount();
  const available = members.filter(m => !content.planters.some(p => p.id === m.id));
  if (!members.length) return <Muted>No verified planters available. Check My crew from the Blocks menu.</Muted>;
  if (!available.length) return null;
  return (
    <Section title="Add from my crew">
      <View style={styles.chips}>
        {available.map(m => (
          <Chip key={m.id} label={memberLabel(m, members)} onPress={() => onAdd(addMembers([m]), [m.id])} />
        ))}
      </View>
      {available.length > 1 && <Button title={`Add all ${available.length}`} variant="secondary"
        onPress={() => onAdd(addMembers(available), available.map(m => m.id))} />}
    </Section>
  );
}

/** Tick names to put them on a piece or a cache, in roster order. Every tick saves to the draft. */
export function AssignSheet({ target, content, onEdit, onClose }: { target: CrewTarget | null; content: PlanContent; onEdit: Edit; onClose: () => void }) {
  const styles = useStyles();
  const { members } = useAccount();
  const piece = target?.type === 'piece' ? content.pieces.find((p) => p.id === target.id) : undefined;
  const cache = target?.type === 'cache' ? content.caches.find((c) => c.id === target.id) : undefined;
  const name = piece?.name ?? cache?.name ?? '';
  // The plan's own roster order, so names stay where the boss expects them.
  const roster = content.planters.map((p) => members.find((m) => m.id === p.id)).filter((m): m is NonNullable<typeof m> => !!m);
  const on = (id: string) => {
    const a = content.assignments.find((x) => x.planterId === id);
    return !!target && (target.type === 'piece' ? a?.pieceId === target.id : a?.cacheId === target.id);
  };
  const count = roster.filter((p) => on(p.id)).length;
  return (
    <Sheet half hideClose visible={!!target} title={`Who's on ${name}?`} onClose={onClose} actions={<Button title="Done" size="big" onPress={onClose} />}>
      {roster.length ? <Text style={styles.count}>{count} of {roster.length} on {name}</Text> : null}
      <CheckList
        options={roster.map((p) => {
          const a = content.assignments.find((x) => x.planterId === p.id);
          const elsewhere = on(p.id)
            ? undefined
            : target?.type === 'piece'
              ? content.pieces.find((x) => x.id === a?.pieceId)?.name
              : content.caches.find((x) => x.id === a?.cacheId)?.name;
          return { value: p.id, label: memberLabel(p, members), sublabel: elsewhere ? `Now on ${elsewhere}` : undefined };
        })}
        checked={on}
        onToggle={(id) => target && void run(onEdit, (target.type === 'piece' ? togglePlanterOnPiece : togglePlanterOnCache)(id, target.id))}
      />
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

/** One planter's piece and cache, or removal from this plan only. */
export function PlanterSheet({ planterId, content, onEdit, onClose }: { planterId: ID | null; content: PlanContent; onEdit: Edit; onClose: () => void }) {
  const styles = useStyles();
  const { members } = useAccount();
  const planter = members.find(m => m.id === planterId && content.planters.some(p => p.id === m.id));
  const a = content.assignments.find((x) => x.planterId === planterId);
  return (
    <Sheet half hideClose visible={!!planter} title={planter ? memberLabel(planter, members) : ''} onClose={onClose} actions={<Button title="Done" size="big" onPress={onClose} />}>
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
          <Button
            title={`Remove ${planter.name} from this plan`}
            variant="remove"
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { fontSize: font.body, fontWeight: '700', color: colors.text },
  count: { fontSize: font.body, color: colors.textMuted },
}));
