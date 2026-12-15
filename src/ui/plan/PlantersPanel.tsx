import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { loadList } from '../../core/plan';
import type { ID, PlanContent } from '../../core/types';
import { showError } from '../alerts';
import { Button } from '../Button';
import { Card } from '../Card';
import { fmtCountsInline, fmtInt } from '../format';
import { useOtherCrew } from '../hooks/useOtherCrew';
import { EmptyState, Section } from '../Section';
import { makeStyles, useColors } from '../appearance';
import { font, radii, spacing, touch } from '../theme';
import { copyCrew, crewByNeed, type CrewRow } from './crewEdits';
import { AddPlanters, PlanterSheet } from './CrewSheets';

type Edit = (fn: (c: PlanContent) => PlanContent) => Promise<void>;

/** The crew at a glance, one row each. Tap a row to change that planter. */
export function PlantersPanel({ blockId, content, onEdit }: { blockId: ID; content: PlanContent; onEdit: Edit }) {
  const colors = useColors();
  const styles = useStyles();
  const [open, setOpen] = useState<ID | null>(null);
  const other = useOtherCrew(blockId);
  const run = (fn: (c: PlanContent) => PlanContent) => onEdit(fn).catch((e) => showError('Could not save the change', e));

  const { needs, placed } = crewByNeed(content);
  // The warning icon and the words carry the flag, not colour alone.
  const row = ({ planter: p, where }: CrewRow, needsWork: boolean) => (
    <Pressable key={p.id} accessibilityRole="button" onPress={() => setOpen(p.id)} style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
      {needsWork ? <Ionicons name="alert-circle" size={22} color={colors.warning} /> : null}
      <View style={styles.flex}>
        <Text style={styles.name}>{p.name}</Text>
        <Text style={[styles.where, needsWork && styles.missing]}>{where}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <AddPlanters content={content} onAdd={(fn) => void run(fn)} />
      {content.planters.length === 0 ? (
        <>
          {other ? (
            <Button
              title={`Copy the crew from ${other.blockName}`}
              subtitle={`${other.planters.length} ${other.planters.length === 1 ? 'planter' : 'planters'}`}
              size="big"
              onPress={() => void run(copyCrew(other.planters))}
            />
          ) : null}
          <EmptyState title="No planters yet" message="Type or paste your crew above. Then tap a piece on the map to put people on it." />
        </>
      ) : (
        <>
          {needs.length ? (
            <Section title={`Needs a piece or cache (${needs.length})`}>
              <View style={styles.roster}>{needs.map((r) => row(r, true))}</View>
            </Section>
          ) : null}
          {placed.length ? (
            <Section title={needs.length ? `Placed (${placed.length})` : 'Crew'}>
              <View style={styles.roster}>{placed.map((r) => row(r, false))}</View>
            </Section>
          ) : null}
        </>
      )}
      <PlanterSheet planterId={open} content={content} onEdit={onEdit} onClose={() => setOpen(null)} />
    </View>
  );
}

/** Truck / heli manifest: totals by species across all caches, plus per-cache breakdown. */
export function LoadListPanel({ content }: { content: PlanContent }) {
  const styles = useStyles();
  const totals = loadList(content);
  const grand = totals.reduce((s, t) => s + t.count, 0);
  return (
    <View style={styles.wrap}>
      <Section title="Load list">
        {totals.length === 0 ? <EmptyState title="No trees planned yet" message="Add caches with tree counts on the map." /> : null}
        {totals.map((t) => (
          <View key={t.species} style={styles.loadRow}>
            <Text style={styles.loadSpecies}>{t.species}</Text>
            <Text style={styles.loadCount}>{fmtInt(t.count)}</Text>
          </View>
        ))}
        {totals.length > 0 ? (
          <View style={[styles.loadRow, styles.loadTotal]}>
            <Text style={styles.loadSpecies}>Total</Text>
            <Text style={styles.loadCount}>{fmtInt(grand)}</Text>
          </View>
        ) : null}
      </Section>
      <Section title="By cache">
        {content.caches.map((c) => (
          <Card key={c.id} title={c.name}>
            <Text style={styles.body}>{fmtCountsInline(c.trees)}</Text>
          </Card>
        ))}
      </Section>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: spacing.lg },
  flex: { flex: 1 },
  roster: { backgroundColor: colors.surface, borderRadius: radii.card, paddingHorizontal: spacing.lg },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.big, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { opacity: 0.6 },
  name: { fontSize: font.large, fontWeight: '700', color: colors.text },
  where: { fontSize: font.small, color: colors.textMuted },
  missing: { color: colors.warning, fontWeight: '700' },
  body: { fontSize: font.body, color: colors.text },
  loadRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  loadTotal: { borderBottomWidth: 0, borderTopWidth: 2, borderTopColor: colors.border },
  loadSpecies: { fontSize: font.large, fontWeight: '700', color: colors.text },
  loadCount: { fontSize: font.title, fontWeight: '800', color: colors.text },
}));
