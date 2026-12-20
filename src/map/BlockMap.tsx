import { useCallback, useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';
import Svg, { Polyline } from 'react-native-svg';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Camera,
  GeoJSONSource,
  ImageSource,
  Layer,
  Map,
  NativeUserLocation,
  type CameraRef,
  type MapRef,
  type StyleSpecification,
  type SymbolLayerSpecification,
} from '@maplibre/maplibre-react-native';
import type { Block, ID, LngLat, PieceStatus, PlanContent } from '../core/types';
import type { Insets } from './fit';
import { useColors } from '../ui/appearance';
import { buildDraftFeatures, buildEditFeatures, emptyFC, buildGhostFeatures, buildPinFeatures, buildPlanFeatures, selectionFromFeatures, type MapPin, type Selection } from './features';
import { blockBounds, ensureMinSize, isValidLngLat, padBounds, toLngLatBounds } from './geo';
import { BASEMAP_STYLE_URL, COLORS, FALLBACK_STYLE, LABEL_FONT } from './style';
import { lassoToRing, strokeToLine } from './simplify';
import { useUserLocationInternal, type UserLocationState } from './useUserLocation';
import { edgeMidpoints, pickHandle, ringCrossesItself, tapAction } from './ringEdit';
import { drawHint, useRingEdit } from './useRingEdit';
import { registerOpenFreeMapUserAgent } from './openFreeMapAgent';

// Before the first map request: OpenFreeMap asks every app to identify itself.
registerOpenFreeMapUserAgent();

export type MapMode =
  | { kind: 'view' }
  | { kind: 'place-point'; onPlace: (p: LngLat) => void }
  | { kind: 'draw-polygon'; onDone: (ring: LngLat[]) => void; onCancel: () => void }
  /** Move, add and delete the corners of an existing shape. */
  | { kind: 'edit-polygon'; ring: LngLat[]; onDone: (ring: LngLat[]) => void; onCancel: () => void }
  /** Drag a finger around an area (lasso). Two fingers still pan and zoom. */
  | { kind: 'draw-freehand'; open?: boolean; onDone: (ring: LngLat[]) => void; onCancel: () => void }
  | { kind: 'move-point'; id: ID; onMove: (p: LngLat) => void };

export interface BlockMapProps {
  /** Keep the camera and controls clear of the host screen's overlays. */
  contentInsets?: Partial<Insets>;
  /** An editor can offer map import when the picture map has no coordinate frame. */
  onOpenLayers?: () => void;
  onMapReadyChange?: (ready: boolean) => void;
  block: Block;
  plan: PlanContent | null;
  pieceStatuses?: Record<ID, PieceStatus>;
  highlightIds?: ID[];
  ghostPlan?: PlanContent | null;
  cacheLabels?: Record<ID, string>;
  /** Assigned cache the planter can bring into view. */
  cacheTarget?: LngLat;
  startAtCache?: boolean;
  mode?: MapMode;
  showUserLocation?: boolean;
  userLocation?: UserLocationState;
  onSelect?: (sel: Exclude<Selection, { type: 'sketch' }> | null) => void;
  onSelectSketch?: (id: ID) => void;
  /** Crew pins drawn above everything in the plan. */
  pins?: MapPin[];
  style?: StyleProp<ViewStyle>;
}

/** Layers queried for taps in view mode. */
const SELECTABLE_LAYERS = ['cl-pin-circle', 'cl-cache-circle', 'cl-hazard-point', 'cl-hazard-area-fill', 'cl-piece-fill'];
/** Half-size of the tap box in px: 44 px square, generous for gloves. */
const TAP_RADIUS = 22;
const EMPTY_FC = emptyFC();

const RECENTER_ZOOM = 16;

const pointGeom = ['==', ['geometry-type'], 'Point'] as any;
const polygonGeom = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]] as any;
const highlighted = ['==', ['get', 'highlight'], true] as any;

const labelLayout = (size: number): NonNullable<SymbolLayerSpecification['layout']> => ({
  'text-field': ['get', 'label'],
  'text-font': LABEL_FONT,
  'text-size': size,
  'text-allow-overlap': false,
  'text-optional': true,
});
const labelPaint = { 'text-color': COLORS.labelText, 'text-halo-color': COLORS.labelHalo, 'text-halo-width': 2 } as const;

export function BlockMap(props: BlockMapProps): JSX.Element {
  const {
    block,
    plan,
    pieceStatuses,
    highlightIds,
    ghostPlan,
    cacheLabels,
    cacheTarget,
    startAtCache,
    mode = { kind: 'view' },
    showUserLocation = true,
    onSelect,
    onSelectSketch,
    pins,
    style,
  } = props;

  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const [mapStyle, setMapStyle] = useState<string | StyleSpecification>(BASEMAP_STYLE_URL);
  const [draft, setDraft] = useState<LngLat[]>([]);
  const ringEdit = useRingEdit(mode);
  const editRing = ringEdit.state.ring;
  const editFc = useMemo(() => buildEditFeatures(editRing, ringEdit.state.sel), [editRing, ringEdit.state.sel]);
  const [stroke, setStroke] = useState<[number, number][]>([]);
  const [strokeHint, setStrokeHint] = useState('');
  const [projecting, setProjecting] = useState(false);
  const strokeRef = useRef<[number, number][]>([]);
  const strokeGeneration = useRef(0);

  useEffect(() => () => { strokeGeneration.current += 1; }, [mode.kind]);

  const sampleStroke = (x: number, y: number) => {
    const last = strokeRef.current.at(-1);
    if (last && Math.hypot(last[0] - x, last[1] - y) < 3) return;
    strokeRef.current = [...strokeRef.current, [x, y]];
    setStroke(strokeRef.current);
  };

  const finishStroke = async (x: number, y: number) => {
    if (mode.kind !== 'draw-freehand') return;
    sampleStroke(x, y);
    const points = strokeRef.current;
    strokeRef.current = [];
    const path = mode.open ? strokeToLine(points, 2.5, 8) : lassoToRing(points, 2.5, 24);
    const map = mapRef.current;
    if (!path || !map) {
      setStroke([]);
      setStrokeHint(mode.open ? 'Drag a longer line.' : 'Drag around the whole area.');
      return;
    }
    const generation = ++strokeGeneration.current;
    setProjecting(true);
    try {
      const coords = await Promise.all(path.map((point) => map.unproject(point)));
      if (strokeGeneration.current !== generation) return;
      if (!coords.every(isValidLngLat)) throw new Error('Invalid map position');
      mode.onDone(coords);
    } catch {
      if (strokeGeneration.current === generation) setStrokeHint('Could not place the drawing. Try again.');
    } finally {
      if (strokeGeneration.current === generation) {
        setStroke([]);
        setProjecting(false);
      }
    }
  };
  const ownLocation = useUserLocationInternal(showUserLocation && !props.userLocation);
  const loc = props.userLocation ?? ownLocation;

  // ---- data ----
  const effectiveHighlights = useMemo(() => {
    const ids = [...(highlightIds ?? [])];
    if (mode.kind === 'move-point') ids.push(mode.id);
    return ids;
  }, [highlightIds, mode]);

  const planFc = useMemo(
    () => buildPlanFeatures(plan, { statuses: pieceStatuses, highlightIds: effectiveHighlights, cacheLabels }),
    [plan, pieceStatuses, effectiveHighlights, cacheLabels],
  );
  const pinFc = useMemo(() => buildPinFeatures(pins, effectiveHighlights), [pins, effectiveHighlights]);
  const ghostFc = useMemo(() => buildGhostFeatures(ghostPlan), [ghostPlan]);
  const draftFc = useMemo(() => buildDraftFeatures(draft), [draft]);

  const bounds = useMemo(() => {
    const b = blockBounds(block, plan);
    return b ? toLngLatBounds(ensureMinSize(padBounds(b, 30), 300)) : null;
  }, [block, plan]);

  const top = props.contentInsets?.top ?? 0;
  const bottom = props.contentInsets?.bottom ?? 0;
  const cameraPadding = useMemo(() => ({
    top: top + 48, right: 32, bottom: bottom + 112, left: 32,
  }), [top, bottom]);

  // Initial view: fit the block once. Later plan edits must not yank the camera around.
  const initialViewState = useMemo(
    () =>
      startAtCache && cacheTarget
        ? { center: cacheTarget, zoom: RECENTER_ZOOM }
        : bounds
          ? { bounds, padding: cameraPadding }
          : { center: [-122.5, 54] as LngLat, zoom: 4 }, // BC interior, until there is data
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const fittedBlockId = useRef<ID | null>(bounds ? block.id : null);
  useEffect(() => {
    // Fit when the block changes, or when the first data appears for a block that started empty.
    if (bounds && fittedBlockId.current !== block.id) {
      fittedBlockId.current = block.id;
      cameraRef.current?.fitBounds(bounds, { padding: cameraPadding, duration: 600 });
    }
  }, [block.id, bounds, cameraPadding]);

  // Reset the in-progress polygon whenever we leave/enter draw mode.
  useEffect(() => {
    setDraft([]);
  }, [mode.kind]);

  // ---- interaction ----
  const handlePress = useCallback(
    async (e: { nativeEvent: { lngLat: LngLat; point: [number, number] } }) => {
      const { lngLat, point } = e.nativeEvent;
      switch (mode.kind) {
        case 'place-point':
          mode.onPlace(lngLat);
          return;
        case 'move-point':
          mode.onMove(lngLat);
          return;
        case 'draw-polygon':
          setDraft((d) => [...d, lngLat]);
          return;
        case 'edit-polygon': {
          const map = mapRef.current;
          if (!map) return;
          try {
            const [corners, mids] = await Promise.all([
              Promise.all(editRing.map((p) => map.project(p))),
              Promise.all(edgeMidpoints(editRing).map((p) => map.project(p))),
            ]);
            const hit = pickHandle(point, corners as [number, number][], mids as [number, number][], TAP_RADIUS + 4);
            const action = tapAction(ringEdit.state, hit, lngLat);
            if (action) ringEdit.dispatch(action);
          } catch {
            // A tap that could not be placed changes nothing.
          }
          return;
        }
        case 'view': {
          if (!onSelect && !onSelectSketch) return;
          try {
            const [x, y] = point;
            const features =
              (await mapRef.current?.queryRenderedFeatures(
                [
                  [x - TAP_RADIUS, y - TAP_RADIUS],
                  [x + TAP_RADIUS, y + TAP_RADIUS],
                ],
                { layers: onSelectSketch ? [...SELECTABLE_LAYERS, 'cl-sketch-line', 'cl-sketch-label'] : SELECTABLE_LAYERS },
              )) ?? [];
            const selected = selectionFromFeatures(features);
            if (selected?.type === 'sketch') onSelectSketch?.(selected.id);
            else onSelect?.(selected);
          } catch {
            onSelect?.(null);
          }
        }
      }
    },
    [mode, onSelect, onSelectSketch, editRing, ringEdit],
  );

  const recenter = useCallback(() => {
    if (loc.position) cameraRef.current?.easeTo({ center: loc.position, zoom: RECENTER_ZOOM, duration: 600 });
  }, [loc.position]);
  const showCache = useCallback(() => {
    if (cacheTarget) cameraRef.current?.easeTo({ center: cacheTarget, zoom: RECENTER_ZOOM, duration: 600 });
  }, [cacheTarget]);
  const fitBlock = useCallback(() => {
    if (bounds) cameraRef.current?.fitBounds(bounds, { padding: cameraPadding, duration: 600 });
  }, [bounds, cameraPadding]);

  // Remount overlays (in the right z-order) when the set of imported layers changes,
  // because MapLibre appends newly mounted layers on top.
  const overlaysKey = block.layers.map((l) => l.id).join('|');
  const drawing = mode.kind === 'draw-polygon';
  const editing = mode.kind === 'edit-polygon';

  return (
    <View style={[styles.container, style]}>
      <Map
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        onPress={handlePress}
        onDidFailLoadingMap={() => {
          // No signal and no offline pack: keep plan overlays usable on a plain background.
          if (mapStyle === BASEMAP_STYLE_URL) setMapStyle(FALLBACK_STYLE as StyleSpecification);
        }}
        doubleTapZoom={mode.kind === 'view'}
        touchPitch={false}
        compass
        compassPosition={{ top: top + 10, right: 12 }}
        scaleBar
        scaleBarPosition={{ top: top + 10, left: 12 }}
        attributionPosition={{ bottom: bottom + 8, left: 8 }}
        logo={false}
      >
        <Camera ref={cameraRef} initialViewState={initialViewState} maxZoom={20} />

        <Overlays key={overlaysKey}>
          {/* Imported rasters (GeoTIFF / GeoPDF renders), bottom-most */}
          {block.layers.map((l) =>
            l.kind === 'raster' ? (
              <ImageSource key={l.id} id={`cl-raster-src-${l.id}`} url={l.imageUri} coordinates={l.corners}>
                <Layer
                  id={`cl-raster-${l.id}`}
                  type="raster"
                  paint={{ 'raster-opacity': l.opacity ?? 1, 'raster-fade-duration': 0 }}
                />
              </ImageSource>
            ) : null,
          )}

          {/* Imported vector reference data (boundary, roads, streams): a dashed ink line, like the block line on a paper map */}
          {block.layers.map((l) =>
            l.kind === 'vector' ? (
              <GeoJSONSource key={l.id} id={`cl-vector-src-${l.id}`} data={l.geojson as any}>
                <Layer
                  id={`cl-vector-fill-${l.id}`}
                  type="fill"
                  filter={polygonGeom}
                  paint={{ 'fill-color': COLORS.vector, 'fill-opacity': 0.04 }}
                />
                <Layer
                  id={`cl-vector-line-${l.id}`}
                  type="line"
                  paint={{ 'line-color': COLORS.vector, 'line-width': 2, 'line-opacity': 0.75, 'line-dasharray': [3, 2] }}
                  layout={{ 'line-join': 'round' }}
                />
                <Layer
                  id={`cl-vector-point-${l.id}`}
                  type="circle"
                  filter={pointGeom}
                  paint={{ 'circle-color': COLORS.vector, 'circle-radius': 5, 'circle-stroke-color': COLORS.labelHalo, 'circle-stroke-width': 1.5 }}
                />
              </GeoJSONSource>
            ) : null,
          )}

          {/* Previous version (review screen): faded + dashed, underneath */}
          <GeoJSONSource id="cl-ghost-poly-src" data={ghostFc.polygons}>
            <Layer id="cl-ghost-fill" type="fill" paint={{ 'fill-color': COLORS.ghost, 'fill-opacity': 0.08 }} />
            <Layer
              id="cl-ghost-line"
              type="line"
              paint={{ 'line-color': COLORS.ghost, 'line-width': 2, 'line-opacity': 0.7, 'line-dasharray': [2, 2] }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="cl-ghost-point-src" data={ghostFc.points}>
            <Layer
              id="cl-ghost-point"
              type="circle"
              paint={{
                'circle-radius': 9,
                'circle-color': 'rgba(0,0,0,0)',
                'circle-stroke-color': COLORS.ghost,
                'circle-stroke-width': 2,
                'circle-stroke-opacity': 0.7,
              }}
            />
          </GeoJSONSource>

          {/* Hazard areas */}
          <GeoJSONSource id="cl-hazard-area-src" data={planFc.hazardAreas}>
            <Layer id="cl-hazard-area-fill" type="fill" paint={{ 'fill-color': COLORS.hazardAreaFill, 'fill-opacity': 0.3 }} />
            <Layer
              id="cl-hazard-area-line"
              type="line"
              paint={{ 'line-color': COLORS.hazardAreaLine, 'line-width': ['get', 'lineWidth'], 'line-dasharray': [3, 1.5] }}
            />
          </GeoJSONSource>

          {/* Pieces: a pale tint each until started, then spruce, then blue when complete */}
          <GeoJSONSource id="cl-piece-src" data={planFc.pieces}>
            <Layer
              id="cl-piece-fill"
              type="fill"
              paint={{ 'fill-color': ['get', 'fillColor'], 'fill-opacity': ['get', 'fillOpacity'] }}
            />
            <Layer
              id="cl-piece-halo"
              type="line"
              filter={highlighted}
              paint={{ 'line-color': COLORS.highlightHalo, 'line-width': 11, 'line-opacity': 0.9 }}
              layout={{ 'line-join': 'round' }}
            />
            <Layer
              id="cl-piece-line"
              type="line"
              paint={{ 'line-color': ['get', 'lineColor'], 'line-width': ['get', 'lineWidth'] }}
              layout={{ 'line-join': 'round' }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="cl-piece-label-src" data={planFc.pieceLabels}>
            <Layer id="cl-piece-label" type="symbol" layout={{ ...labelLayout(16), 'text-line-height': 1.15 }} paint={{ ...labelPaint, 'text-halo-width': 2.5 }} />
          </GeoJSONSource>

          <GeoJSONSource id="cl-sketch-line-src" data={planFc.sketchLines}>
            <Layer id="cl-sketch-halo" type="line" paint={{ 'line-color': '#FFFFFF', 'line-width': ['+', ['get', 'lineWidth'], 2] }} />
            <Layer id="cl-sketch-line" type="line" paint={{ 'line-color': ['get', 'color'], 'line-width': ['get', 'lineWidth'] }}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }} />
          </GeoJSONSource>
          <GeoJSONSource id="cl-sketch-label-src" data={planFc.sketchLabels}>
            <Layer id="cl-sketch-label" type="symbol"
              layout={{ ...labelLayout(14), 'text-anchor': 'bottom', 'text-offset': [0, -0.45] }}
              paint={{ ...labelPaint, 'text-color': ['get', 'color'], 'text-halo-width': ['case', ['get', 'highlight'], 3, 2] }} />
          </GeoJSONSource>

          {/* Caches: flagging-tape pink with a dark edge, the way a cache is flagged in the bush */}
          <GeoJSONSource id="cl-cache-src" data={planFc.caches}>
            <Layer
              id="cl-cache-halo"
              type="circle"
              filter={highlighted}
              paint={{ 'circle-radius': ['+', ['get', 'radius'], 7], 'circle-color': COLORS.highlightHalo, 'circle-opacity': 0.9 }}
            />
            <Layer
              id="cl-cache-circle"
              type="circle"
              paint={{
                'circle-radius': ['get', 'radius'],
                'circle-color': COLORS.cache,
                'circle-stroke-color': COLORS.cacheStroke,
                'circle-stroke-width': 2.5,
              }}
            />
            {/* The highlighted cache is always named; the others give way when they would collide. */}
            <Layer
              id="cl-cache-label"
              type="symbol"
              filter={['!=', ['get', 'highlight'], true] as any}
              layout={{ ...labelLayout(14), 'text-anchor': 'top', 'text-offset': [0, 1.3] }}
              paint={labelPaint}
            />
            <Layer
              id="cl-cache-label-highlight"
              type="symbol"
              filter={highlighted}
              layout={{ ...labelLayout(14), 'text-anchor': 'top', 'text-offset': [0, 1.3], 'text-allow-overlap': true }}
              paint={labelPaint}
            />
          </GeoJSONSource>

          {/* Hazards are drawn after caches so their symbols and words sit on top. */}
          <GeoJSONSource id="cl-hazard-point-src" data={planFc.hazardPoints}>
            <Layer
              id="cl-hazard-point"
              type="circle"
              paint={{
                'circle-radius': ['get', 'radius'],
                'circle-color': COLORS.hazardPoint,
                'circle-stroke-color': '#fff',
                'circle-stroke-width': 2.5,
              }}
            />
            <Layer
              id="cl-hazard-label"
              type="symbol"
              layout={{ ...labelLayout(13), 'text-anchor': 'top', 'text-offset': [0, 1.2], 'text-allow-overlap': true }}
              paint={{ ...labelPaint, 'text-color': COLORS.hazardPoint }}
            />
          </GeoJSONSource>

          <GeoJSONSource id="cl-hazard-area-label-src" data={planFc.hazardAreas}>
            <Layer id="cl-hazard-area-label" type="symbol"
              layout={{ ...labelLayout(13), 'text-allow-overlap': true }}
              paint={{ ...labelPaint, 'text-color': COLORS.hazardPoint }} />
          </GeoJSONSource>

          {/* Crew pins: a white diamond-ish ring so they never read as caches or plan hazards */}
          <GeoJSONSource id="cl-pin-src" data={pinFc}>
            <Layer
              id="cl-pin-circle"
              type="circle"
              paint={{
                'circle-radius': ['get', 'radius'],
                'circle-color': '#FFFFFF',
                'circle-opacity': ['case', ['==', ['get', 'resolved'], true], 0.5, 1],
                'circle-stroke-width': 5,
                'circle-stroke-opacity': ['case', ['==', ['get', 'resolved'], true], 0.4, 1],
                'circle-stroke-color': [
                  'match',
                  ['get', 'tone'],
                  'danger',
                  COLORS.pinDanger,
                  'request',
                  COLORS.pinRequest,
                  COLORS.pinInfo,
                ],
              }}
            />
            <Layer
              id="cl-pin-label"
              type="symbol"
              layout={{ ...labelLayout(13), 'text-anchor': 'bottom', 'text-offset': [0, -1.2] }}
              paint={labelPaint}
            />
          </GeoJSONSource>

          {/* In-progress polygon while drawing */}
          <GeoJSONSource id="cl-draft-shape-src" data={draftFc.shape}>
            <Layer id="cl-draft-fill" type="fill" filter={polygonGeom} paint={{ 'fill-color': COLORS.draft, 'fill-opacity': 0.2 }} />
            <Layer id="cl-draft-line" type="line" paint={{ 'line-color': COLORS.draft, 'line-width': 3 }} />
          </GeoJSONSource>
          <GeoJSONSource id="cl-draft-vertex-src" data={draftFc.vertices}>
            <Layer
              id="cl-draft-vertex"
              type="circle"
              paint={{
                'circle-radius': ['case', ['==', ['get', 'first'], true], 10, 8],
                'circle-color': '#fff',
                'circle-stroke-color': COLORS.draft,
                'circle-stroke-width': 3,
              }}
            />
          </GeoJSONSource>

          {/* A shape being reshaped: outline, a "+" on each edge, and its corners on top */}
          <GeoJSONSource id="cl-edit-shape-src" data={editing ? editFc.shape : EMPTY_FC}>
            <Layer id="cl-edit-fill" type="fill" filter={polygonGeom} paint={{ 'fill-color': COLORS.draft, 'fill-opacity': 0.2 }} />
            <Layer id="cl-edit-line" type="line" paint={{ 'line-color': ringEdit.crosses ? COLORS.hazardAreaLine : COLORS.draft, 'line-width': 3 }} />
          </GeoJSONSource>
          <GeoJSONSource id="cl-edit-mid-src" data={editing ? editFc.mids : EMPTY_FC}>
            <Layer id="cl-edit-mid" type="circle" paint={{ 'circle-radius': 7, 'circle-color': '#fff', 'circle-opacity': 0.9, 'circle-stroke-color': COLORS.draft, 'circle-stroke-width': 1.5 }} />
            <Layer id="cl-edit-mid-plus" type="symbol" layout={{ 'text-field': '+', 'text-size': 14, 'text-font': LABEL_FONT, 'text-allow-overlap': true, 'text-ignore-placement': true }} paint={{ 'text-color': COLORS.draft }} />
          </GeoJSONSource>
          <GeoJSONSource id="cl-edit-corner-src" data={editing ? editFc.corners : EMPTY_FC}>
            <Layer
              id="cl-edit-corner"
              type="circle"
              paint={{
                'circle-radius': ['case', ['==', ['get', 'picked'], true], 14, 10],
                'circle-color': ['case', ['==', ['get', 'picked'], true], COLORS.draft, '#fff'],
                'circle-stroke-color': ['case', ['==', ['get', 'picked'], true], '#fff', COLORS.draft],
                'circle-stroke-width': 3,
              }}
            />
          </GeoJSONSource>
        </Overlays>

        {showUserLocation && loc.permission === 'granted' ? <NativeUserLocation mode="heading" /> : null}
      </Map>

      {mode.kind === 'draw-freehand' ? (
        <View
          style={StyleSheet.absoluteFill}
          pointerEvents="box-only"
          onStartShouldSetResponder={() => !projecting}
          onResponderGrant={({ nativeEvent }) => {
            strokeRef.current = [];
            setStrokeHint('');
            sampleStroke(nativeEvent.locationX, nativeEvent.locationY);
          }}
          onResponderMove={({ nativeEvent }) => sampleStroke(nativeEvent.locationX, nativeEvent.locationY)}
          onResponderRelease={({ nativeEvent }) => { void finishStroke(nativeEvent.locationX, nativeEvent.locationY); }}
          onResponderTerminate={() => { strokeRef.current = []; setStroke([]); }}
        >
          <Svg width="100%" height="100%" pointerEvents="none">
            <Polyline points={stroke.map(([x, y]) => `${x},${y}`).join(' ')} fill="none"
              stroke={COLORS.draft} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
        </View>
      ) : null}

      {/* Mode hint banner */}
      {mode.kind === 'draw-freehand' || mode.kind === 'draw-polygon' || mode.kind === 'edit-polygon' ? (
        <View style={[styles.banner, { top: top + 48 }]} pointerEvents="none">
          <Text style={styles.bannerText}>
            {mode.kind === 'draw-freehand'
              ? strokeHint || (mode.open ? 'Drag a finger to draw a line' : 'Drag a finger around the area')
              : mode.kind === 'edit-polygon'
                ? ringEdit.hint
                : drawHint(draft)}
          </Text>
        </View>
      ) : null}

      {/* Keep destinations together along the bottom edge */}
      {mode.kind === 'view' ? <View style={[styles.sideButtons, { bottom: bottom + 36 }]} pointerEvents="box-none">
        {cacheTarget ? <RoundButton label="Cache" onPress={showCache} accessibilityLabel="Center on my assigned cache" /> : null}
        {bounds ? <RoundButton label="Fit" onPress={fitBlock} accessibilityLabel="Show whole block" /> : null}
        {showUserLocation ? (
          <RoundButton
            label="Me"
            onPress={recenter}
            disabled={!loc.position}
            accessibilityLabel={loc.position ? 'Center on my location' : loc.permission === 'denied' ? 'GPS off' : 'Waiting for GPS'}
          />
        ) : null}
      </View> : null}

      {mode.kind === 'draw-freehand' ? (
        <View style={[styles.drawBar, { bottom: bottom + 32 }]} pointerEvents="box-none">
          <BigButton label="Cancel" onPress={() => {
            strokeGeneration.current += 1;
            strokeRef.current = [];
            setStroke([]);
            setStrokeHint('');
            setProjecting(false);
            mode.onCancel();
          }} />
        </View>
      ) : null}

      {/* Drawing controls */}
      {drawing ? (
        <View style={[styles.drawBar, { bottom: bottom + 32 }]} pointerEvents="box-none">
          <BigButton
            label="Cancel"
            onPress={() => {
              setDraft([]);
              mode.onCancel();
            }}
          />
          <BigButton label="Undo" disabled={draft.length === 0} onPress={() => setDraft((d) => d.slice(0, -1))} />
          <BigButton
            label="Done"
            primary
            disabled={draft.length < 3 || ringCrossesItself(draft)}
            onPress={() => {
              const ring = draft;
              setDraft([]);
              mode.onDone(ring);
            }}
          />
        </View>
      ) : null}

      {/* Reshaping controls */}
      {editing ? (
        <View style={[styles.drawBar, { bottom: bottom + 32 }]} pointerEvents="box-none">
          <BigButton label="Cancel" onPress={mode.onCancel} />
          <BigButton label="Undo" disabled={ringEdit.state.past.length === 0} onPress={() => ringEdit.dispatch({ type: 'undo' })} />
          {ringEdit.state.sel !== null ? (
            <BigButton label="Delete" disabled={!ringEdit.canDelete} onPress={() => ringEdit.dispatch({ type: 'delete' })} />
          ) : (
            <BigButton label="Redo" disabled={ringEdit.state.future.length === 0} onPress={() => ringEdit.dispatch({ type: 'redo' })} />
          )}
          <BigButton label="Done" primary disabled={!ringEdit.canDone} onPress={() => mode.onDone(editRing)} />
        </View>
      ) : null}
    </View>
  );
}

/** Fragment wrapper used only so a `key` can force a remount of all overlay layers. */
function Overlays({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function RoundButton(p: { label: string; onPress: () => void; disabled?: boolean; accessibilityLabel: string }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={p.onPress}
      disabled={p.disabled}
      accessibilityRole="button"
      accessibilityLabel={p.accessibilityLabel}
      accessibilityState={{ disabled: p.disabled }}
      style={({ pressed }) => [styles.round, { backgroundColor: colors.bg, borderColor: colors.border }, p.disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text style={[styles.roundText, { color: colors.text }]}>{p.label}</Text>
    </Pressable>
  );
}

function BigButton(p: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={p.onPress}
      disabled={p.disabled}
      accessibilityRole="button"
      accessibilityLabel={p.label}
      accessibilityState={{ disabled: p.disabled }}
      style={({ pressed }) => [styles.big, { backgroundColor: p.disabled ? colors.disabledBg : p.primary ? colors.primary : colors.surface, borderColor: p.primary && !p.disabled ? colors.primaryInk : colors.border }, pressed && styles.pressed]}
    >
      <Text style={[styles.bigText, { color: p.disabled ? colors.disabledText : p.primary ? colors.primaryText : colors.text }]}>{p.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  banner: {
    position: 'absolute',
    marginHorizontal: 12,
    alignSelf: 'center',
    backgroundColor: '#102A23',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
  },
  bannerText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  sideButtons: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', gap: 10 },
  round: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  roundText: { fontSize: 18, fontWeight: '800' },
  drawBar: {
    position: 'absolute',
    left: 12,
    right: 12,

    flexDirection: 'row',
    gap: 12,
  },
  big: {
    flex: 1,
    minHeight: 56,
    borderWidth: 2,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  bigText: { fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
