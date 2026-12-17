import React, { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, Text, View } from 'react-native';
import { centroid, newId, polygonAreaHa } from '../../core/plan';
import type { Block, Cache, Hazard, ID, LngLat, PlanContent, Piece, SketchMark } from '../../core/types';
import { BlockMap, type MapMode } from '../../map';
import { chooseSheet, confirm, showError } from '../alerts';
import { Button } from '../Button';
import { fmtCountsInline, fmtHa, speciesFromBlock } from '../format';
import { Sheet, TextPromptSheet } from '../Sheet';
import { nextName, removeCache, removeHazard, removePiece, removeSketchMark, upsertCache, upsertHazard, upsertPiece, upsertSketchMark } from '../planEdits';
import { makeStyles, useColors } from '../appearance';
import { font, radius, spacing, typo } from '../theme';
import { inheritedPiece } from './crewEdits';
import { AssignSheet, type CrewTarget } from './CrewSheets';
import { CacheSheet, HazardSheet, NoteSheet, PieceSheet } from './FeatureSheets';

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
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const edge = Math.max(bottom, spacing.lg);
  const [mapReady, setMapReady] = useState(true);
  const [toolbarHeight, setToolbarHeight] = useState(64);
  const [footerHeight, setFooterHeight] = useState(56);
  const [tool, setTool] = useState<Tool>({ kind: 'view' });
  const [selection, setSelection] = useState<Selection>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [sketchMenu, setSketchMenu] = useState(false);
  const [mark, setMark] = useState<SketchMark | null>(null);
  const [crew, setCrew] = useState<CrewTarget | null>(null);
  /** The piece or cache whose note is being written (straight after drawing, or from its panel). */
  const [noteFor, setNoteFor] = useState<{ type: 'piece' | 'cache'; id: ID; title: string; note?: string; isNew?: boolean } | null>(null);
  const speciesOptions = useMemo(() => speciesFromBlock(block, content), [block, content]);

  const run = async (fn: (c: PlanContent) => PlanContent) => {
    try {
      await onEdit(fn);
    } catch (e) {
      showError('Could not save the change', e);
    }
  };

  const toView = () => setTool({ kind: 'view' });

  /** A new cache loaded like the last one. */
  const freshCache = (position: LngLat): Cache => {
    const like = [...content.caches].reverse().find((c) => c.trees.length > 0);
    return { id: newId(), name: nextName('Cache', content.caches), position, trees: like ? like.trees.map((t) => ({ ...t })) : [] };
  };

  // Once there is something to copy, a new cache or piece is saved straight away and left selected,
  // with what it copied on show. Only the first one stops at the form.
  const addCache = (position: LngLat) => {
    const cache = freshCache(position);
    if (!cache.trees.length) return setSheet({ type: 'cache', isNew: true, value: cache });
    setSelection({ type: 'cache', id: cache.id });
    void run(upsertCache(cache));
  };

  const addPiece = (ring: LngLat[], withCache: boolean) => {
    const prescription = inheritedPiece(content.pieces);
    const piece: Piece = { id: newId(), name: nextName('Piece', content.pieces), polygon: ring, prescription };
    if (!prescription) return setSheet({ type: 'piece', isNew: true, withCache, value: piece });
    setSelection({ type: 'piece', id: piece.id });
    savePiece(piece, withCache);
    // Drawn by hand: ask for the note while the piece is fresh in mind. Skip leaves it without one.
    setNoteFor({ type: 'piece', id: piece.id, title: piece.name, isNew: true });
  };

  const saveNote = (target: NonNullable<typeof noteFor>, note: string | undefined) => {
    void run((c) => {
      if (target.type === 'piece') {
        const p = c.pieces.find((x) => x.id === target.id);
        return p ? upsertPiece({ ...p, notes: note })(c) : c;
      }
      const k = c.caches.find((x) => x.id === target.id);
      return k ? upsertCache({ ...k, notes: note })(c) : c;
    });
  };

  const savePiece = (piece: Piece, withCache: boolean) => {
    if (!withCache) return void run(upsertPiece(piece));
    const cache = freshCache(centroid(piece.polygon));
    void run((c) => upsertCache(cache)(upsertPiece(piece)(c)));
  };

  const mode: MapMode = (() => {
    switch (tool.kind) {
      case 'add-cache':
        return {
          kind: 'place-point',
          onPlace: (p: LngLat) => {
            toView();
            addCache(p);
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
              addPiece(ring, false);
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
    lasso: 'Drag a finger around the piece.',
    sketch: 'Tap where the text should go.',
    move: 'Tap the new spot on the map.',
  };

  /** After a lasso: what is this area? */
  const labelArea = async (ring: LngLat[]) => {
    const ha = fmtHa(polygonAreaHa(ring));
    const what = await chooseSheet(`What did you draw? (${ha})`, undefined, [
      { label: 'Piece', value: 'piece' },
      { label: 'Piece with its own cache', value: 'cache-area' },
      { label: 'Hazard zone', value: 'hazard', destructive: true },
    ]);
    if (what === 'hazard') {
      setSheet({ type: 'hazard', isNew: true, value: { id: newId(), kind: 'area', geometry: ring, note: '' } });
    } else if (what === 'piece' || what === 'cache-area') {
      addPiece(ring, what === 'cache-area');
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
  return (
    <View style={styles.flex}>
      <BlockMap
        block={block}
        plan={content}
        mode={mode}
        contentInsets={{ top: toolbarHeight + spacing.sm, bottom: footerHeight + edge }}
        onOpenLayers={() => router.push(`/boss/${block.id}/layers`)}
        onMapReadyChange={setMapReady}
        highlightIds={highlightIds ?? (selection ? [selection.id] : undefined)}
        onSelectSketch={(id) => { if (tool.kind === 'view') setSelection({ type: 'sketch', id }); }}
        showUserLocation
        pins={pins}
        onSelect={(sel) => {
          if (tool.kind === 'view') setSelection(sel && sel.type !== 'pin' ? { type: sel.type, id: sel.id } : null);
        }}
        style={styles.flex}
      />

      <View style={styles.topBar} pointerEvents="box-none" onLayout={(e) => setToolbarHeight(e.nativeEvent.layout.height)}>
        {banner ? <Text style={styles.banner}>{banner}</Text> : null}
        {mapReady && tool.kind === 'view' ? (
          <View style={styles.toolbar}>
            <ToolItem icon="scan-outline" label="Draw piece" main onPress={() => setTool({ kind: 'lasso' })} accessibilityLabel="Draw a piece by dragging a finger around it. You can also make it a hazard zone." />
            <ToolItem icon="cube-outline" label="Cache" onPress={() => setTool({ kind: 'add-cache' })} accessibilityLabel="Add a cache" />
            <ToolItem icon="brush-outline" label="Sketch" accessibilityLabel="Sketch on the map" onPress={() => setSketchMenu(true)} />
            <ToolItem icon="ellipsis-horizontal" label="More" accessibilityLabel="More: add a piece or hazard" onPress={more} />
          </View>
        ) : null}
      </View>

      <View style={[styles.bottom, { bottom: edge }]} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
        {selection && selectedInfo && tool.kind === 'view' ? (
          <View style={styles.selPanel}>
            <View style={styles.selButtons}>
              <Text style={styles.selTitle} numberOfLines={2}>{selectedInfo.title}</Text>
              <Button size="small" variant="ghost" title="Done" onPress={() => setSelection(null)} />
            </View>
            {selectedInfo.detail ? <Text style={styles.selDetail} numberOfLines={2}>{selectedInfo.detail}</Text> : null}
            {selection.type === 'cache' || selection.type === 'piece' ? (
              <NoteLine
                note={selectedInfo.note}
                onPress={() => setNoteFor({ type: selection.type as 'cache' | 'piece', id: selection.id, title: selectedInfo.title, note: selectedInfo.note })}
              />
            ) : null}
            {selection.type === 'cache' || selection.type === 'piece' ? (
              <Button title="Choose planters" onPress={() => setCrew({ type: selection.type as 'cache' | 'piece', id: selection.id })} />
            ) : null}
            <View style={styles.selButtons}>
              <Button style={styles.flex} size="small" variant="secondary" title="Edit" onPress={openSelected} />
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
      <NoteSheet
        target={noteFor}
        onClose={() => setNoteFor(null)}
        onSave={(note) => {
          if (noteFor) saveNote(noteFor, note);
          setNoteFor(null);
        }}
      />
      <AssignSheet target={crew} content={content} onEdit={onEdit} onClose={() => setCrew(null)} />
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
          setSelection({ type: 'piece', id: p.id });
          savePiece(p, !!withCache);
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

/** The note on the selected piece or cache, or a way to add one. */
function NoteLine({ note, onPress }: { note?: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={note ? `Note: ${note}. Edit note` : 'Add a note for the crew'}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.noteLine, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={note ? 'document-text-outline' : 'add-circle-outline'} size={20} color={note ? colors.text : colors.primary} />
      <Text style={[styles.noteText, !note && styles.noteAdd]} numberOfLines={3}>{note ?? 'Add a note for the crew'}</Text>
      {note ? <Ionicons name="create-outline" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

/** One compact item of the floating tool pill. */
function ToolItem({ icon, label, main, onPress, accessibilityLabel }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; main?: boolean; onPress: () => void; accessibilityLabel?: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} style={({ pressed }) => [styles.toolItem, main && styles.toolItemMain, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={21} color={main ? colors.primaryText : colors.text} />
      <Text style={[styles.toolText, main && styles.toolTextMain]} maxFontSizeMultiplier={1.25} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Pressable>
  );
}

function describe(sel: Selection, c: PlanContent): { title: string; detail?: string; note?: string; movable: boolean } | null {
  if (!sel) return null;
  if (sel.type === 'sketch') {
    const mark = c.sketch?.find((item) => item.id === sel.id);
    return mark ? { title: mark.label, detail: MARK_LABELS[mark.kind], movable: false } : null;
  }
  if (sel.type === 'cache') {
    const x = c.caches.find((v) => v.id === sel.id);
    if (!x) return null;
    const names = c.planters.filter((p) => c.assignments.some((a) => a.planterId === p.id && a.cacheId === x.id)).map((p) => p.name);
    return { title: x.name, detail: [fmtCountsInline(x.trees), names.join(', ')].filter(Boolean).join(' · '), note: x.notes, movable: true };
  }
  if (sel.type === 'piece') {
    const x = c.pieces.find((v) => v.id === sel.id);
    if (!x) return null;
    const who = c.assignments.filter((a) => a.pieceId === x.id).map((a) => c.planters.find((p) => p.id === a.planterId)?.name).filter(Boolean);
    const rx = x.prescription;
    const spec = [rx?.densityPerHa ? `${rx.densityPerHa}/ha` : null, rx?.spacingM ? `${rx.spacingM} m` : null, rx?.species?.join(', ') || null].filter(Boolean).join(' · ');
    return { title: x.name, detail: [fmtHa(polygonAreaHa(x.polygon)), spec, who.join(', ') || 'nobody yet'].filter(Boolean).join(' · '), note: x.notes, movable: false };
  }
  const x = c.hazards.find((v) => v.id === sel.id);
  return x ? { title: `Hazard: ${x.note}`, detail: x.kind === 'area' ? 'Area' : undefined, movable: x.kind === 'point' } : null;
}

const useStyles = makeStyles((colors) => ({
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
  toolbar: { width: '100%', maxWidth: 418, alignSelf: 'center', flexDirection: 'row', gap: 2, padding: 4, borderRadius: 22, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  toolItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 54, borderRadius: 18 },
  toolItemMain: { flex: 1.3, backgroundColor: colors.primary },
  toolText: { fontSize: 14, fontWeight: '700', color: colors.text },
  toolTextMain: { color: colors.primaryText },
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
  bottom: { position: 'absolute', left: spacing.sm, right: spacing.sm, gap: spacing.sm },
  selPanel: { backgroundColor: colors.bg, borderRadius: radius, borderWidth: 2, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  selTitle: { ...typo.headline, flex: 1, color: colors.text },
  selDetail: { fontSize: font.body, color: colors.text },
  selButtons: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  noteLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingVertical: spacing.xs },
  noteText: { flex: 1, fontSize: font.body, color: colors.text },
  noteAdd: { color: colors.primary, fontWeight: '700' },
}));
