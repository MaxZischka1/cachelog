import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { centroid, newId, polygonAreaHa } from '../../core/plan';
import type { Block, Cache, Hazard, ID, LngLat, PlanContent, Piece, Planter, SketchMark } from '../../core/types';
import { BlockMap, type MapMode } from '../../map';
import { chooseSheet, confirm, showError } from '../alerts';
import { Button } from '../Button';
import { fmtCountsInline, fmtHa, speciesFromBlock } from '../format';
import { TextField } from '../NumberField';
import { Chip } from '../Pickers';
import { Sheet, TextPromptSheet } from '../Sheet';
import { nextName, removeCache, removeHazard, removePiece, removeSketchMark, setAssignment, upsertCache, upsertHazard, upsertPiece, upsertPlanter, upsertSketchMark } from '../planEdits';
import { colors, font, radius, spacing } from '../theme';
import { CacheSheet, HazardSheet, PieceSheet } from './FeatureSheets';

type Edit = (fn: (c: PlanContent) => PlanContent) => Promise<void>;

type Tool =
  | { kind: 'view' }
  | { kind: 'add-cache' }
  | { kind: 'draw-piece'; redrawId?: ID }
  | { kind: 'add-hazard-point' }
  | { kind: 'draw-hazard-area' }
  | { kind: 'lasso' }
  | { kind: 'sketch'; markKind: SketchMark['kind'] }
  | { kind: 'move'; type: 'cache' | 'hazard'; id: ID };

type Selection = { type: 'cache' | 'piece' | 'hazard' | 'sketch'; id: ID } | null;

type SheetState =
  | { type: 'cache'; value: Cache; isNew: boolean }
  /** withCache: a cache area, so the piece gets its own cache in the middle when saved. */
  | { type: 'piece'; value: Piece; isNew: boolean; withCache?: boolean }
  | { type: 'hazard'; value: Hazard; isNew: boolean }
  | null;

const MARK_LABELS: Record<SketchMark['kind'], string> = {
  treeline: 'Treeline',
  arrow: 'Arrow',
  freehand: 'Freehand mark',
  label: 'Text label',
};

export interface PlanMapEditorProps {
  /** Open crew pins, shown for context while planning (not editable here). */
  pins?: import('../../map').MapPin[];
  block: Block;
  content: PlanContent;
  onEdit: Edit;
  /** Shown at the bottom when nothing is selected (e.g. Review & publish). */
  footer?: React.ReactNode;
  /** Shown above the toolbar, e.g. "Quick change: make one edit". */
  banner?: string;
  highlightIds?: ID[];
}

/** Full-screen map with a toolbar for adding/moving/deleting caches, pieces and hazards. */
export function PlanMapEditor({ block, content, onEdit, footer, banner, highlightIds, pins }: PlanMapEditorProps) {
  const [tool, setTool] = useState<Tool>({ kind: 'view' });
  const [selection, setSelection] = useState<Selection>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [sketchMenu, setSketchMenu] = useState(false);
  const [mark, setMark] = useState<SketchMark | null>(null);
  const [crew, setCrew] = useState<{ cacheId: ID; planterIds: ID[]; added: Planter[] } | null>(null);
  const [newCrewName, setNewCrewName] = useState('');
  const speciesOptions = useMemo(() => speciesFromBlock(block, content), [block, content]);

  const run = async (fn: (c: PlanContent) => PlanContent) => {
    try {
      await onEdit(fn);
    } catch (e) {
      showError('Could not save the change', e);
    }
  };

  const toView = () => setTool({ kind: 'view' });

  const mode: MapMode = (() => {
    switch (tool.kind) {
      case 'add-cache':
        return {
          kind: 'place-point',
          onPlace: (p: LngLat) => {
            toView();
            setSheet({ type: 'cache', isNew: true, value: { id: newId(), name: nextName('Cache', content.caches), position: p, trees: [] } });
          },
        };
      case 'add-hazard-point':
        return {
          kind: 'place-point',
          onPlace: (p: LngLat) => {
            toView();
            setSheet({ type: 'hazard', isNew: true, value: { id: newId(), kind: 'point', geometry: [p], note: '' } });
          },
        };
      case 'draw-piece': {
        const redrawId = tool.redrawId;
        return {
          kind: 'draw-polygon',
          onCancel: toView,
          onDone: (ring: LngLat[]) => {
            toView();
            if (ring.length < 3) {
              showError('Piece not drawn', 'A piece needs at least 3 corners.');
              return;
            }
            const existing = redrawId ? content.pieces.find((p) => p.id === redrawId) : undefined;
            if (existing) {
              void run(upsertPiece({ ...existing, polygon: ring }));
            } else {
              setSheet({ type: 'piece', isNew: true, value: { id: newId(), name: nextName('Piece', content.pieces), polygon: ring } });
            }
          },
        };
      }
      case 'draw-hazard-area':
        return {
          kind: 'draw-polygon',
          onCancel: toView,
          onDone: (ring: LngLat[]) => {
            toView();
            if (ring.length < 3) return;
            setSheet({ type: 'hazard', isNew: true, value: { id: newId(), kind: 'area', geometry: ring, note: '' } });
          },
        };
      case 'sketch': {
        const finish = (path: LngLat[]) => {
          toView();
          setMark({ id: newId(), kind: tool.markKind, label: '', path });
        };
        if (tool.markKind === 'label') return { kind: 'place-point', onPlace: (point) => finish([point]) };
        return {
          kind: 'draw-freehand',
          open: true,
          onCancel: toView,
          onDone: finish,
        };
      }
      case 'lasso':
        return {
          kind: 'draw-freehand',
          onCancel: toView,
          onDone: (ring: LngLat[]) => {
            toView();
            void labelArea(ring);
          },
        };
      case 'move': {
        const { type, id } = tool;
        return {
          kind: 'move-point',
          id,
          onMove: (p: LngLat) => {
            toView();
            if (type === 'cache') {
              const c = content.caches.find((x) => x.id === id);
              if (c) void run(upsertCache({ ...c, position: p }));
            } else {
              const h = content.hazards.find((x) => x.id === id);
              if (h) void run(upsertHazard({ ...h, geometry: [p] }));
            }
          },
        };
      }
      default:
        return { kind: 'view' };
    }
  })();

  const instructions: Record<Tool['kind'], string> = {
    view: '',
    'add-cache': 'Tap the map where the cache is.',
    'add-hazard-point': 'Tap the map where the hazard is.',
    'draw-piece': 'Tap the corners of the piece, then Done on the map.',
    'draw-hazard-area': 'Tap the corners of the hazard area, then Done on the map.',
    lasso: 'Drag a finger around the area.',
    sketch: 'Tap where the text should go.',
    move: 'Tap the new spot on the map.',
  };

  /** After a lasso: what is this area? */
  const labelArea = async (ring: LngLat[]) => {
    const ha = fmtHa(polygonAreaHa(ring));
    const what = await chooseSheet(`What is this area? (${ha})`, undefined, [
      { label: 'Cache area: piece with its own cache', value: 'cache-area' },
      { label: 'Piece', value: 'piece' },
      { label: 'Hazard zone', value: 'hazard', destructive: true },
    ]);
    if (what === 'hazard') {
      setSheet({ type: 'hazard', isNew: true, value: { id: newId(), kind: 'area', geometry: ring, note: '' } });
    } else if (what === 'piece' || what === 'cache-area') {
      setSheet({ type: 'piece', isNew: true, withCache: what === 'cache-area', value: { id: newId(), name: nextName('Piece', content.pieces), polygon: ring } });
    }
  };

  const more = async () => {
    const pick = await chooseSheet('Add', undefined, [
      { label: 'Piece (tap corners)', value: 'piece' },
      { label: 'Hazard spot', value: 'hazard-point' },
      { label: 'Hazard area (tap corners)', value: 'hazard-area' },
    ]);
    if (pick === 'piece') setTool({ kind: 'draw-piece' });
    if (pick === 'hazard-point') setTool({ kind: 'add-hazard-point' });
    if (pick === 'hazard-area') setTool({ kind: 'draw-hazard-area' });
  };

  const openSelected = () => {
    if (!selection) return;
    if (selection.type === 'cache') {
      const v = content.caches.find((x) => x.id === selection.id);
      if (v) setSheet({ type: 'cache', value: v, isNew: false });
    } else if (selection.type === 'piece') {
      const v = content.pieces.find((x) => x.id === selection.id);
      if (v) setSheet({ type: 'piece', value: v, isNew: false });
    } else if (selection.type === 'sketch') {
      setMark(content.sketch?.find((item) => item.id === selection.id) ?? null);
    } else {
      const v = content.hazards.find((x) => x.id === selection.id);
      if (v) setSheet({ type: 'hazard', value: v, isNew: false });
    }
  };

  const deleteFeature = async (sel: NonNullable<Selection>, label: string) => {
    const extra = sel.type === 'piece' ? ' Planters assigned to it will be unassigned.' : '';
    if (!(await confirm(`Delete ${label}?`, `This only changes the draft until you publish.${extra}`, 'Delete', true))) return;
    setSheet(null);
    setSelection(null);
    await run(sel.type === 'cache' ? removeCache(sel.id) : sel.type === 'piece' ? removePiece(sel.id) : sel.type === 'sketch' ? removeSketchMark(sel.id) : removeHazard(sel.id));
  };

  const selectedInfo = describe(selection, content);
  const crewList = [...content.planters, ...(crew?.added ?? [])];
  const addCrewMember = () => {
    const name = newCrewName.trim();
    if (!crew || !name) return;
    if (crewList.some((planter) => planter.name.toLowerCase() === name.toLowerCase())) {
      showError('Name already used', 'Select that planter or add a last initial.');
      return;
    }
    const planter = { id: newId(), name };
    setCrew({ ...crew, added: [...crew.added, planter], planterIds: [...crew.planterIds, planter.id] });
    setNewCrewName('');
  };

  return (
    <View style={styles.flex}>
      <BlockMap
        block={block}
        plan={content}
        mode={mode}
        highlightIds={highlightIds ?? (selection ? [selection.id] : undefined)}
        onSelectSketch={(id) => { if (tool.kind === 'view') setSelection({ type: 'sketch', id }); }}
        showUserLocation
        pins={pins}
        onSelect={(sel) => {
          if (tool.kind === 'view') setSelection(sel && sel.type !== 'pin' ? { type: sel.type, id: sel.id } : null);
        }}
        style={styles.flex}
      />

      <View style={styles.topBar} pointerEvents="box-none">
        {banner ? <Text style={styles.banner}>{banner}</Text> : null}
        {tool.kind === 'view' ? (
          <View style={styles.toolbar}>
            <Button style={styles.toolMain} title="Draw area" onPress={() => setTool({ kind: 'lasso' })} accessibilityLabel="Draw an area by dragging: cache area, piece or hazard zone" />
            <Button style={styles.tool} variant="secondary" title="+ Cache" onPress={() => setTool({ kind: 'add-cache' })} />
            <Button style={styles.tool} variant="secondary" title="Sketch" onPress={() => setSketchMenu(true)} />
            <Button style={styles.tool} variant="secondary" title="More" onPress={more} />
          </View>
        ) : null}
      </View>

      <View style={styles.bottom}>
        {selection && selectedInfo && tool.kind === 'view' ? (
          <View style={styles.selPanel}>
            <Text style={styles.selTitle}>{selectedInfo.title}</Text>
            {selectedInfo.detail ? <Text style={styles.selDetail}>{selectedInfo.detail}</Text> : null}
            {selection.type === 'cache' ? (
              <Button size="small" title="Assign crew" onPress={() => {
                setNewCrewName('');
                setCrew({
                  cacheId: selection.id,
                  planterIds: content.assignments.filter((assignment) => assignment.cacheId === selection.id).map((assignment) => assignment.planterId),
                  added: [],
                });
              }} />
            ) : null}
            <View style={styles.selButtons}>
              <Button style={styles.flex} size="small" title="Edit" onPress={openSelected} />
              {selection.type === 'piece' ? (
                <Button style={styles.flex} size="small" variant="secondary" title="Redraw" onPress={() => setTool({ kind: 'draw-piece', redrawId: selection.id })} />
              ) : selectedInfo.movable ? (
                <Button
                  style={styles.flex}
                  size="small"
                  variant="secondary"
                  title="Move"
                  onPress={() => setTool({ kind: 'move', type: selection.type === 'cache' ? 'cache' : 'hazard', id: selection.id })}
                />
              ) : null}
              <Button style={styles.flex} size="small" variant="danger" title="Delete" onPress={() => deleteFeature(selection, selectedInfo.title)} />
            </View>
            <Button size="small" variant="ghost" title="Done" onPress={() => setSelection(null)} />
          </View>
        ) : tool.kind === 'view' ? (
          footer
        ) : tool.kind === 'draw-piece' || tool.kind === 'draw-hazard-area' || tool.kind === 'lasso' || (tool.kind === 'sketch' && tool.markKind !== 'label') ? null : (
          // The map shows its own hint at the top and Cancel/Done only for drawing; give place/move a way out.
          <View style={styles.modeBar}>
            <Text style={styles.modeText}>{instructions[tool.kind]}</Text>
            <Button title="Cancel" variant="secondary" size="small" onPress={toView} />
          </View>
        )}
      </View>

      <Sheet visible={sketchMenu} title="Draw on the map" onClose={() => setSketchMenu(false)}>
        {(Object.keys(MARK_LABELS) as SketchMark['kind'][]).map((kind) => (
          <Button key={kind} title={MARK_LABELS[kind]} variant="secondary" onPress={() => {
            setSketchMenu(false);
            setTool({ kind: 'sketch', markKind: kind });
          }} />
        ))}
      </Sheet>
      <TextPromptSheet
        visible={!!mark}
        title={mark?.kind === 'label' ? 'Text label' : mark ? `Label ${MARK_LABELS[mark.kind].toLowerCase()}` : 'Label mark'}
        placeholder={mark?.label || 'Name or instruction'}
        confirmLabel="Save mark"
        onCancel={() => setMark(null)}
        onSubmit={(label) => {
          if (mark) {
            setSelection({ type: 'sketch', id: mark.id });
            void run(upsertSketchMark({ ...mark, label }));
          }
          setMark(null);
        }}
      />
      <Sheet
        visible={!!crew}
        title={`Crew at ${content.caches.find((cache) => cache.id === crew?.cacheId)?.name ?? 'cache'}`}
        onClose={() => setCrew(null)}
        actions={<Button title="Save crew" disabled={!crew || crewList.length === 0} onPress={() => {
          if (!crew) return;
          const { cacheId, planterIds, added } = crew;
          const selectedIds = new Set(planterIds);
          setCrew(null);
          void run((plan) => {
            if (!plan.caches.some((cache) => cache.id === cacheId)) return plan;
            const withNewPlanters = added.reduce((updated, planter) => upsertPlanter(planter)(updated), plan);
            return withNewPlanters.planters.reduce((updated, planter) => {
              const assignment = updated.assignments.find((entry) => entry.planterId === planter.id);
              const selected = selectedIds.has(planter.id);
              if (selected === (assignment?.cacheId === cacheId)) return updated;
              return setAssignment(planter.id, assignment?.pieceId, selected ? cacheId : undefined)(updated);
            }, withNewPlanters);
          });
        }} />}
      >
        <View style={styles.selButtons}>
          <TextField style={styles.flex} label="New planter" value={newCrewName} onChangeText={setNewCrewName} onSubmitEditing={addCrewMember} />
          <Button title="Add" disabled={!newCrewName.trim()} onPress={addCrewMember} />
        </View>
        {crewList.length > 0 ? (
          <View style={styles.crewList}>
            {crewList.map((planter) => {
              const assigned = content.assignments.find((assignment) => assignment.planterId === planter.id);
              const other = assigned?.cacheId === crew?.cacheId ? undefined : content.caches.find((cache) => cache.id === assigned?.cacheId);
              return <Chip key={planter.id} label={planter.name} sublabel={other?.name} selected={crew?.planterIds.includes(planter.id)} onPress={() => {
                setCrew((current) => current && {
                  ...current,
                  planterIds: current.planterIds.includes(planter.id)
                    ? current.planterIds.filter((id) => id !== planter.id)
                    : [...current.planterIds, planter.id],
                });
              }} />;
            })}
          </View>
        ) : null}
      </Sheet>
      <CacheSheet
        value={sheet?.type === 'cache' ? sheet.value : null}
        isNew={!!sheet?.isNew}
        speciesOptions={speciesOptions}
        onClose={() => setSheet(null)}
        onSave={(c) => {
          setSheet(null);
          setSelection({ type: 'cache', id: c.id });
          void run(upsertCache(c));
        }}
        onDelete={() => sheet?.type === 'cache' && deleteFeature({ type: 'cache', id: sheet.value.id }, sheet.value.name)}
      />
      <PieceSheet
        value={sheet?.type === 'piece' ? sheet.value : null}
        isNew={!!sheet?.isNew}
        speciesOptions={speciesOptions}
        onClose={() => setSheet(null)}
        onSave={(p) => {
          const withCache = sheet?.type === 'piece' && sheet.withCache;
          setSheet(null);
          if (!withCache) return void run(upsertPiece(p));
          const cache: Cache = { id: newId(), name: nextName('Cache', content.caches), position: centroid(p.polygon), trees: [] };
          void run((c) => upsertCache(cache)(upsertPiece(p)(c)));
        }}
        onDelete={() => sheet?.type === 'piece' && deleteFeature({ type: 'piece', id: sheet.value.id }, sheet.value.name)}
      />
      <HazardSheet
        value={sheet?.type === 'hazard' ? sheet.value : null}
        isNew={!!sheet?.isNew}
        onClose={() => setSheet(null)}
        onSave={(h) => {
          setSheet(null);
          void run(upsertHazard(h));
        }}
        onDelete={() => sheet?.type === 'hazard' && deleteFeature({ type: 'hazard', id: sheet.value.id }, 'this hazard')}
      />
    </View>
  );
}

function describe(sel: Selection, c: PlanContent): { title: string; detail?: string; movable: boolean } | null {
  if (!sel) return null;
  if (sel.type === 'sketch') {
    const mark = c.sketch?.find((item) => item.id === sel.id);
    return mark ? { title: mark.label, detail: MARK_LABELS[mark.kind], movable: false } : null;
  }
  if (sel.type === 'cache') {
    const x = c.caches.find((v) => v.id === sel.id);
    if (!x) return null;
    const names = c.planters.filter((p) => c.assignments.some((a) => a.planterId === p.id && a.cacheId === x.id)).map((p) => p.name);
    return { title: x.name, detail: [fmtCountsInline(x.trees), names.join(', ')].filter(Boolean).join(' · '), movable: true };
  }
  if (sel.type === 'piece') {
    const x = c.pieces.find((v) => v.id === sel.id);
    if (!x) return null;
    const who = c.assignments.filter((a) => a.pieceId === x.id).map((a) => c.planters.find((p) => p.id === a.planterId)?.name).filter(Boolean);
    return { title: x.name, detail: `${fmtHa(polygonAreaHa(x.polygon))}${who.length ? ` · ${who.join(', ')}` : ''}`, movable: false };
  }
  const x = c.hazards.find((v) => v.id === sel.id);
  return x ? { title: `Hazard: ${x.note}`, detail: x.kind === 'area' ? 'Area' : undefined, movable: x.kind === 'point' } : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: spacing.sm, gap: spacing.sm },
  banner: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
    borderWidth: 2,
    borderRadius: radius,
    padding: spacing.sm,
    fontSize: font.body,
    fontWeight: '700',
    color: colors.text,
    overflow: 'hidden',
  },
  toolbar: { flexDirection: 'row', gap: spacing.sm },
  tool: { flex: 1, paddingHorizontal: spacing.xs },
  toolMain: { flex: 1.4, paddingHorizontal: spacing.xs },
  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 2,
    borderRadius: radius,
    padding: spacing.sm,
  },
  modeText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  bottom: { position: 'absolute', bottom: spacing.lg, left: spacing.sm, right: spacing.sm, gap: spacing.sm },
  selPanel: { backgroundColor: colors.bg, borderRadius: radius, borderWidth: 2, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  selTitle: { fontSize: font.large, fontWeight: '800', color: colors.text },
  selDetail: { fontSize: font.body, color: colors.text },
  crewList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  selButtons: { flexDirection: 'row', gap: spacing.sm },
});
