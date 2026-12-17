import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, Text, View } from 'react-native';
import { centroid, newId, pointInPolygon, polygonAreaHa } from '../../core/plan';
import type { Block, Cache, Hazard, ID, LngLat, PlanContent, Piece, SketchMark } from '../../core/types';
import { BlockMap, type MapMode } from '../../map';
import { chooseSheet, showError } from '../alerts';
import { Button } from '../Button';
import { fmtCountsInline, fmtHa, speciesFromBlock } from '../format';
import { Sheet, TextPromptSheet } from '../Sheet';
import { nextName, removeCache, removeHazard, removePiece, removeSketchMark, upsertCache, upsertHazard, upsertPiece, upsertSketchMark } from '../planEdits';
import { makeStyles, useColors } from '../appearance';
import { font, radius, spacing, touch, typo } from '../theme';
import { inheritedPiece } from './crewEdits';
import { AssignSheet, type CrewTarget } from './CrewSheets';
import { CacheSheet, HazardSheet, NoteSheet, PieceSheet } from './FeatureSheets';
import { emptyHistory, recordChange, redoStep, undoStep, type EditHistory } from './editHistory';
import { UndoToast, type Undoable } from '../UndoToast';

type Edit = (fn: (c: PlanContent) => PlanContent) => Promise<void>;

type Tool =
  | { kind: 'view' }
  | { kind: 'add-cache' }
  | { kind: 'draw-piece'; redrawId?: ID }
  | { kind: 'add-hazard-point' }
  | { kind: 'draw-hazard-area' }
  | { kind: 'lasso' }
  | { kind: 'sketch'; markKind: SketchMark['kind'] }
  | { kind: 'move'; type: 'cache' | 'hazard'; id: ID }
  /** Move, add or delete the corners of a piece or hazard area. */
  | { kind: 'reshape'; type: 'piece' | 'hazard'; id: ID };

type Selection = { type: 'cache' | 'piece' | 'hazard' | 'sketch'; id: ID } | null;

type SheetState =
  | { type: 'cache'; value: Cache; isNew: boolean }
  /** withCache: a cache area, so the piece gets its own cache in the middle when saved. */
  | { type: 'piece'; value: Piece; isNew: boolean; withCache?: boolean }
  | { type: 'hazard'; value: Hazard; isNew: boolean }
  | null;

const DRAWN_ID = 'drawn-shape';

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
  /**
   * Filled with a way to make tracked edits from outside the map (the Crew tab), so they land in
   * the same Undo history as the map's own changes.
   */
  editsRef?: React.Ref<(label: string) => Edit>;
}

/** Full-screen map with a toolbar for adding/moving/deleting caches, pieces and hazards. */
export function PlanMapEditor({ block, content, onEdit, footer, banner, highlightIds, pins, editsRef }: PlanMapEditorProps) {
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
  /** A lasso just drawn, shown on the map while the boss says what it is. */
  const [drawn, setDrawn] = useState<LngLat[] | null>(null);
  /** The piece or cache whose note is being written (straight after drawing, or from its panel). */
  const [noteFor, setNoteFor] = useState<{ type: 'piece' | 'cache'; id: ID; title: string; note?: string; isNew?: boolean } | null>(null);
  const speciesOptions = useMemo(() => speciesFromBlock(block, content), [block, content]);

  // ---- undo and redo ----
  // Every change made here is recorded with the plan as it was just before, so Undo puts it back
  // exactly. Deletes don't ask first: Undo is the safety net, as in any good editor.
  const [history, setHistory] = useState<EditHistory<PlanContent>>(emptyHistory);
  const [toast, setToast] = useState<Undoable | null>(null);
  const toastSeq = useRef(0);
  const say = (text: string, undo?: () => void) => setToast({ id: `t${++toastSeq.current}`, text, undo });
  useEffect(() => {
    // A different block has its own history.
    setHistory(emptyHistory());
    setToast(null);
  }, [block.id]);

  const contentRef = useRef(content);
  contentRef.current = content;
  const run = async (fn: (c: PlanContent) => PlanContent, label?: string) => {
    const seen: { before?: PlanContent; after?: PlanContent } = {};
    const shown = contentRef.current;
    try {
      await onEdit((c) => {
        const next = fn(c);
        seen.before = c;
        seen.after = next;
        return next;
      });
    } catch (e) {
      showError('Could not save the change', e);
      return;
    }
    // Some screens apply the change later, inside a state update; fall back to what was on screen.
    const before = seen.before ?? shown;
    const changed = seen.before ? seen.after !== seen.before : fn(shown) !== shown;
    if (label && changed) {
      setHistory((h) => recordChange(h, label, before));
      // Undo and Redo sit in the toolbar; the toast is only for a delete, where the thing vanishes.
      if (label.startsWith('deleted')) say(cap(label), () => void undo());
      else setToast(null);
    }
  };
  /** For sheets that edit the plan themselves, so their changes can be undone too. */
  const tracked = (label: string) => (fn: (c: PlanContent) => PlanContent) => run(fn, label);
  useImperativeHandle(editsRef, () => tracked);

  // Read through a ref so the toast's Undo, made a few seconds earlier, still sees the latest history.
  const historyRef = useRef(history);
  historyRef.current = history;
  const undo = async () => {
    const step = undoStep(historyRef.current, contentRef.current);
    if (!step) return;
    setHistory(step.history);
    historyRef.current = step.history;
    try {
      await onEdit(() => step.restore);
      setToast(null);
    } catch (e) {
      showError('Could not undo', e);
    }
  };
  const redo = async () => {
    const step = redoStep(historyRef.current, contentRef.current);
    if (!step) return;
    setHistory(step.history);
    historyRef.current = step.history;
    try {
      await onEdit(() => step.restore);
      setToast(null);
    } catch (e) {
      showError('Could not redo', e);
    }
  };

  const toView = () => setTool({ kind: 'view' });

  /**
   * A new cache starts empty: copying another cache's load put thousands of trees where nobody
   * asked for them. Inside a piece it offers that piece's species, with no counts yet.
   */
  const freshCache = (position: LngLat): Cache => {
    const piece = content.pieces.find((p) => p.polygon.length >= 3 && pointInPolygon(position, p.polygon));
    const species = piece?.prescription?.species ?? [];
    return { id: newId(), name: nextName('Cache', content.caches), position, trees: species.map((sp) => ({ species: sp, count: 0 })) };
  };

  // A cache's load is always the boss's call, so a new cache opens its form.
  const addCache = (position: LngLat) => setSheet({ type: 'cache', isNew: true, value: freshCache(position) });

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
    }, `note on ${target.title}`);
  };

  const savePiece = (piece: Piece, withCache: boolean, label = `added ${piece.name}`) => {
    if (!withCache) return void run(upsertPiece(piece), label);
    const cache = { ...freshCache(centroid(piece.polygon)), trees: [] };
    void run((c) => upsertCache(cache)(upsertPiece(piece)(c)), `${label} and ${cache.name}`);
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
              void run(upsertPiece({ ...existing, polygon: ring }), `redrew ${existing.name}`);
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
            if (ring.length >= 3) setDrawn(ring);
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
              if (c) void run(upsertCache({ ...c, position: p }), `moved ${c.name}`);
            } else {
              const h = content.hazards.find((x) => x.id === id);
              if (h) void run(upsertHazard({ ...h, geometry: [p] }), 'moved a hazard');
            }
          },
        };
      }
      case 'reshape': {
        const { type, id } = tool;
        const piece = type === 'piece' ? content.pieces.find((x) => x.id === id) : undefined;
        const hazard = type === 'hazard' ? content.hazards.find((x) => x.id === id && x.kind === 'area') : undefined;
        const ring = piece?.polygon ?? hazard?.geometry;
        if (!ring) return { kind: 'view' };
        return {
          kind: 'edit-polygon',
          ring,
          onCancel: toView,
          onDone: (next: LngLat[]) => {
            toView();
            if (piece) void run(upsertPiece({ ...piece, polygon: next }), `reshaped ${piece.name}`);
            else if (hazard) void run(upsertHazard({ ...hazard, geometry: next }), 'reshaped a hazard area');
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
    reshape: 'Tap a corner, then tap where it goes.',
  };

  /** After a lasso: what is this area? Piece is the usual answer, so it comes first. */
  const labelArea = (what: 'piece' | 'cache-area' | 'hazard') => {
    const ring = drawn;
    setDrawn(null);
    if (!ring) return;
    if (what === 'hazard') setSheet({ type: 'hazard', isNew: true, value: { id: newId(), kind: 'area', geometry: ring, note: '' } });
    else addPiece(ring, what === 'cache-area');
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

  // No "Are you sure?": the change shows with an Undo button, and Undo also brings back the
  // planters that were assigned to a deleted piece.
  const deleteFeature = async (sel: NonNullable<Selection>, label: string) => {
    setSheet(null);
    setSelection(null);
    await run(
      sel.type === 'cache' ? removeCache(sel.id) : sel.type === 'piece' ? removePiece(sel.id) : sel.type === 'sketch' ? removeSketchMark(sel.id) : removeHazard(sel.id),
      `deleted ${label}`,
    );
  };

  // A selection whose feature was undone away has nothing to show.
  useEffect(() => {
    if (selection && !describe(selection, content)) setSelection(null);
  }, [selection, content]);

  const selectedInfo = describe(selection, content);
  return (
    <View style={styles.flex}>
      <BlockMap
        block={block}
        plan={drawn ? { ...content, pieces: [...content.pieces, { id: DRAWN_ID, name: fmtHa(polygonAreaHa(drawn)), polygon: drawn }] } : content}
        mode={mode}
        contentInsets={{ top: toolbarHeight + spacing.sm, bottom: footerHeight + edge }}
        onOpenLayers={() => router.push(`/boss/${block.id}/layers`)}
        onMapReadyChange={setMapReady}
        highlightIds={drawn ? [DRAWN_ID] : highlightIds ?? (selection ? [selection.id] : undefined)}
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
            <ToolItem icon="scan-outline" label="Draw piece" onPress={() => setTool({ kind: 'lasso' })} accessibilityLabel="Draw a piece by dragging a finger around it. You can also make it a hazard zone." />
            <ToolItem icon="cube-outline" label="Cache" onPress={() => setTool({ kind: 'add-cache' })} accessibilityLabel="Add a cache" />
            <ToolItem icon="brush-outline" label="Sketch" accessibilityLabel="Sketch on the map" onPress={() => setSketchMenu(true)} />
            <ToolItem icon="ellipsis-horizontal" label="More" accessibilityLabel="More: add a piece or hazard" onPress={more} />
          </View>
        ) : null}
        {mapReady && tool.kind === 'view' && (history.past.length > 0 || history.future.length > 0) ? (
          <View style={styles.historyBar}>
            <HistoryButton icon="arrow-undo" label="Undo" disabled={history.past.length === 0} hint={history.past.at(-1)?.label} onPress={() => void undo()} />
            <View style={styles.historyDivider} />
            <HistoryButton icon="arrow-redo" label="Redo" disabled={history.future.length === 0} hint={history.future[0]?.label} onPress={() => void redo()} />
          </View>
        ) : null}
      </View>

      <View style={[styles.bottom, { bottom: edge }]} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
        {toast && tool.kind === 'view' ? (
          <View style={styles.toast}>
            <UndoToast line item={toast} onDone={() => setToast(null)} />
          </View>
        ) : null}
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
              {selection.type === 'piece' || selectedInfo.area ? (
                <Button
                  style={styles.flex}
                  size="small"
                  variant="secondary"
                  title="Corners"
                  accessibilityLabel="Move, add or delete corners"
                  onPress={() => { setToast(null); setTool({ kind: 'reshape', type: selection.type === 'piece' ? 'piece' : 'hazard', id: selection.id }); }}
                />
              ) : selectedInfo.movable ? (
                <Button
                  style={styles.flex}
                  size="small"
                  variant="secondary"
                  title="Move"
                  onPress={() => setTool({ kind: 'move', type: selection.type === 'cache' ? 'cache' : 'hazard', id: selection.id })}
                />
              ) : null}
              <Button style={styles.flex} size="small" variant="remove" title="Delete" onPress={() => deleteFeature(selection, selectedInfo.title)} />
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

      <Sheet half hideClose visible={!!drawn} title={drawn ? `What did you draw? (${fmtHa(polygonAreaHa(drawn))})` : ''} onClose={() => setDrawn(null)}
        actions={
          <>
            <Button title="Piece" size="big" onPress={() => labelArea('piece')} />
            <Button title="Piece with its own cache" variant="secondary" onPress={() => labelArea('cache-area')} />
            <Button title="Hazard zone" variant="secondary" onPress={() => labelArea('hazard')} />
            <Button title="Cancel" variant="ghost" onPress={() => setDrawn(null)} />
          </>
        }
      >
        {null}
      </Sheet>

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
            void run(upsertSketchMark({ ...mark, label }), `labelled ${label || 'a mark'}`);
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
      <AssignSheet target={crew} content={content} onEdit={tracked('changed planters')} onClose={() => setCrew(null)} />
      <CacheSheet
        value={sheet?.type === 'cache' ? sheet.value : null}
        isNew={!!sheet?.isNew}
        speciesOptions={speciesOptions}
        onClose={() => setSheet(null)}
        onSave={(c) => {
          setSheet(null);
          setSelection({ type: 'cache', id: c.id });
          void run(upsertCache(c), `${sheet?.isNew ? 'added' : 'edited'} ${c.name}`);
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
          const isNew = !!sheet?.isNew;
          setSelection({ type: 'piece', id: p.id });
          savePiece(p, !!withCache, `${isNew ? 'added' : 'edited'} ${p.name}`);
        }}
        onDelete={() => sheet?.type === 'piece' && deleteFeature({ type: 'piece', id: sheet.value.id }, sheet.value.name)}
      />
      <HazardSheet
        value={sheet?.type === 'hazard' ? sheet.value : null}
        isNew={!!sheet?.isNew}
        onClose={() => setSheet(null)}
        onSave={(h) => {
          const isNew = !!sheet?.isNew;
          setSheet(null);
          void run(upsertHazard(h), isNew ? 'added a hazard' : 'edited a hazard');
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
      <Ionicons name={note ? 'document-text-outline' : 'add-circle-outline'} size={20} color={note ? colors.text : colors.primaryInk} />
      <Text style={[styles.noteText, !note && styles.noteAdd]} numberOfLines={3}>{note ?? 'Add a note for the crew'}</Text>
      {note ? <Ionicons name="create-outline" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

/** Capital first letter, for a label shown on its own. */
function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Undo or Redo on the floating pill under the tools. Says what it would undo, for VoiceOver. */
function HistoryButton({ icon, label, hint, disabled, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; hint?: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}: ${hint}` : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.historyBtn, disabled && { opacity: 0.35 }, pressed && { backgroundColor: colors.primaryMuted }]}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.historyText} maxFontSizeMultiplier={1.2}>{label}</Text>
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

function describe(sel: Selection, c: PlanContent): { title: string; detail?: string; note?: string; movable: boolean; area?: boolean } | null {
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
  return x ? { title: `Hazard: ${x.note}`, detail: x.kind === 'area' ? `Area · ${fmtHa(polygonAreaHa(x.geometry))}` : undefined, movable: x.kind === 'point', area: x.kind === 'area' } : null;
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
  noteLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch.min, paddingVertical: spacing.xs },
  noteText: { flex: 1, fontSize: font.body, color: colors.text },
  noteAdd: { color: colors.primaryInk, fontWeight: '700' },
  historyBar: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', borderRadius: 22, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  historyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch.min, paddingHorizontal: spacing.md, borderRadius: touch.min / 2 },
  historyText: { fontSize: 15, fontWeight: '700', color: colors.text },
  historyDivider: { width: 1, height: 24, backgroundColor: colors.border },
  toast: { backgroundColor: colors.bg, borderRadius: radius, borderWidth: 1, borderColor: colors.border, paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: 2 },
}));
