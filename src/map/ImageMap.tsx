/**
 * Avenza-style block map: the imported map picture (GeoPDF/GeoTIFF) is the map. Pan and pinch it,
 * see yourself on it, and the plan (pieces, caches, hazards, crew pins) drawn on top. Same props as
 * BlockMap, so every screen works with either. Needs no native map library, so it runs in Expo Go.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Polygon, Polyline } from 'react-native-svg';
import { distanceM, pointInPolygon } from '../core/plan';
import type { LngLat, RasterLayer } from '../core/types';
import { makeStyles, useColors, useScheme } from '../ui/appearance';
import { font, fonts, palettes, radii, spacing, touch } from '../ui/theme';

/** The map is dark in both appearances, so everything drawn over it keeps the night colours. */
const colors = palettes.night;
import type { BlockMapProps } from './BlockMap';
import { buildGhostFeatures, buildPinFeatures, buildPlanFeatures, type FC } from './features';
import { projectionAround } from './imageProjection';
import { declutterLabels, fitRect, markerScale, type Insets, type LabelBox, type Rect } from './fit';
import { looseCamera, mapZoomLimits } from './loose';
import { TileLayer } from './TileLayer';
import { byCentre, formatDistance, formatFar, makeFrame, niceDistance, tilesInView, tileZoomFor, viewKey, type MapFrame, type TileRef } from './tiles';
import { basemapFor, COLORS } from './style';
import { isValidLngLat } from './geo';
import { lassoToRing, segDist, strokeToLine } from './simplify';
import { useUserLocationInternal } from './useUserLocation';
import { edgeMidpoints, pickHandle, ringCrossesItself, tapAction } from './ringEdit';
import { drawHint, useRingEdit } from './useRingEdit';

/** Screen-space tap radius for markers: 52 px square, generous for gloves. */
const HIT_PX = 26;
/** Space kept clear around what the first view shows. */
const FIT_PAD = 6;
/** Marker size on the whole-map view; they grow to full size as the map is zoomed in. */
const ICON_MIN_K = 0.62;
const LABEL_MIN_K = 0.85;
/** Share of the picture the plan must cover for the first view to show the whole picture. */
const WHOLE_PICTURE_SHARE = 0.6;

/** Marker design sizes (points, before the whole-map shrink). */
const CACHE_PX = 26;
const CACHE_HL_PX = 34;
const HAZARD_PX = 22;
const PIN_PX = 24;
const ME_HALO_PX = 30;

interface LabelItem {
  id: string;
  kind: 'piece' | 'cache' | 'sketch';
  at: Pt;
  text: string;
  hl: boolean;
  /** Piece size in picture points, to skip names wider than the piece. */
  size?: [number, number];
  /** Height of the label at full size. */
  size1: number;
}

type Pt = [number, number];

/** Latest raster layer on the block: the map picture. */
function basePicture(layers: BlockMapProps['block']['layers']): RasterLayer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (l.kind === 'raster') return l;
  }
  return null;
}

function allPoints(fc: FC): LngLat[] {
  const out: LngLat[] = [];
  const walk = (c: any) => {
    if (Array.isArray(c) && typeof c[0] === 'number') out.push([c[0], c[1]]);
    else if (Array.isArray(c)) c.forEach(walk);
  };
  for (const f of fc.features) walk((f.geometry as any)?.coordinates);
  return out;
}

function rings(fc: FC): { ring: LngLat[]; props: Record<string, any> }[] {
  const out: { ring: LngLat[]; props: Record<string, any> }[] = [];
  for (const f of fc.features) {
    const g: any = f.geometry;
    if (g?.type === 'Polygon') out.push({ ring: g.coordinates[0], props: f.properties ?? {} });
    else if (g?.type === 'MultiPolygon') for (const p of g.coordinates) out.push({ ring: p[0], props: f.properties ?? {} });
  }
  return out;
}

function boundsOf(pts: Pt[]): Rect | null {
  if (!pts.length) return null;
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) {
    x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Grow a rectangle by a share of its size on each side, and by at least `min` points. */
function growRect(r: Rect, share: number, min: number): Rect {
  const gx = Math.max(r.w * share, min);
  const gy = Math.max(r.h * share, min);
  return { x: r.x - gx, y: r.y - gy, w: r.w + gx * 2, h: r.h + gy * 2 };
}

/** Widen a rectangle around its centre so a single marker never zooms the picture to pixels. */
function withMinWidth(r: Rect, minW: number): Rect {
  return r.w >= minW ? r : { ...r, x: r.x - (minW - r.w) / 2, w: minW };
}

function clipTo(r: Rect, box: Rect): Rect {
  const x1 = Math.max(r.x, box.x), y1 = Math.max(r.y, box.y);
  const x2 = Math.min(r.x + r.w, box.x + box.w), y2 = Math.min(r.y + r.h, box.y + box.h);
  return x2 > x1 && y2 > y1 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : box;
}

export function ImageMap(props: BlockMapProps): JSX.Element {
  const { block, plan, pieceStatuses, highlightIds, ghostPlan, cacheLabels, cacheTarget, startAtCache, mode = { kind: 'view' }, showUserLocation, onSelect, onSelectSketch, pins, style } = props;
  const day = useColors();
  const scheme = useScheme();
  const ctl = useCtl();
  const picture = useMemo(() => basePicture(block.layers), [block.layers]);
  const ownLocation = useUserLocationInternal(!!showUserLocation && !props.userLocation);
  const loc = props.userLocation ?? ownLocation;
  const [view, setView] = useState<{ w: number; h: number } | null>(null);
  const [draft, setDraft] = useState<LngLat[]>([]);
  const ringEdit = useRingEdit(mode);
  const editRing = ringEdit.state.ring;
  /** Lasso being dragged, in picture points. */
  const [lasso, setLasso] = useState<Pt[]>([]);
  const lassoRef = useRef<Pt[]>([]);
  const [lassoHint, setLassoHint] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const features = useMemo(
    () => buildPlanFeatures(plan, { statuses: pieceStatuses, highlightIds, cacheLabels }),
    [plan, pieceStatuses, highlightIds, cacheLabels],
  );
  const ghost = useMemo(() => buildGhostFeatures(ghostPlan), [ghostPlan]);
  const pinFC = useMemo(() => buildPinFeatures(pins, highlightIds), [pins, highlightIds]);
  const vectors = useMemo(() => block.layers.filter((l) => l.kind === 'vector'), [block.layers]);

  /** The sheet's corners on the ground (TL, TR, BR, BL): the picture's georeference, or a north-up sheet around the plan. */
  const corners = useMemo((): [LngLat, LngLat, LngLat, LngLat] | null => {
    if (picture && !imgFailed) return picture.corners;
    const pts = [
      ...allPoints(features.pieces),
      ...allPoints(features.caches),
      ...allPoints(features.hazardAreas),
      ...allPoints(features.hazardPoints),
      ...allPoints(features.sketchLines),
      ...allPoints(features.sketchLabels),
      ...vectors.flatMap((v) => allPoints(v.geojson as FC)),
    ];
    const sheet = projectionAround(pts, 0.6);
    if (!sheet) return null;
    return [sheet.toLngLat([0, 0]), sheet.toLngLat([1, 0]), sheet.toLngLat([1, 1]), sheet.toLngLat([0, 1])];
  }, [picture, imgFailed, features, vectors]);

  const ready = corners !== null;
  const { onMapReadyChange } = props;
  useEffect(() => { onMapReadyChange?.(ready); }, [onMapReadyChange, ready]);

  // Content space: north-up Web Mercator, as wide as the view at scale 1. The picture is placed in it rotated by its georeference.
  const frame: MapFrame | null = useMemo(() => (corners && view ? makeFrame(corners, view.w) : null), [corners, view?.w]);
  /** NRCan's basemap for a block in Canada, USGS elsewhere; picked once from the block's middle. */
  const basemap = useMemo(
    () => basemapFor(corners ? [corners.reduce((a, c) => a + c[0], 0) / corners.length, corners.reduce((a, c) => a + c[1], 0) / corners.length] : null),
    [corners],
  );
  const bmMinZ = basemap.minZoom;
  const bmMaxZ = basemap.maxZoom;
  const cw = view?.w ?? 1;
  const ch = frame ? frame.h : cw;
  const toPx = useCallback((ll: LngLat): Pt => (frame ? frame.toPx(ll) : [0, 0]), [frame]);

  const ci = props.contentInsets;
  const insets: Insets = useMemo(
    () => ({ top: ci?.top ?? 0, right: ci?.right ?? 0, bottom: ci?.bottom ?? 0, left: ci?.left ?? 0 }),
    [ci?.top, ci?.right, ci?.bottom, ci?.left],
  );
  /** The whole picture as large as it goes in the view; every zoom limit and marker size hangs off it. */
  const wholeFit = useMemo(() => fitRect({ x: 0, y: 0, w: cw, h: ch }, view ?? { w: cw, h: cw }, insets, FIT_PAD), [cw, ch, view, insets]);
  const limits = useMemo(() => mapZoomLimits(wholeFit.scale), [wholeFit.scale]);

  // ---- camera ----
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const fitSv = useSharedValue(1);
  const start = useRef({ s: 1, x: 0, y: 0 });
  const touched = useRef(false);
  useEffect(() => {
    fitSv.value = wholeFit.scale;
  }, [wholeFit.scale, fitSv]);

  /** Zoom bucket (one step is about 9%): drives stroke widths and label decluttering, not the gestures. */
  const [bucket, setBucket] = useState(0);
  useAnimatedReaction(
    () => Math.round(Math.log2(Math.max(scale.value, 1e-3)) * 8),
    (cur, prev) => {
      if (cur !== prev) runOnJS(setBucket)(cur);
    },
    [],
  );
  const zoom = Math.pow(2, bucket / 8);

  const applyCamera = useCallback(
    (cam: { scale: number; tx: number; ty: number }, animate: boolean) => {
      if (!view) return;
      const c = looseCamera(cam, { w: cw, h: ch }, view, insets);
      const set = (sv: SharedValue<number>, v: number) => (sv.value = animate ? withTiming(v, { duration: 260 }) : v);
      set(scale, c.scale);
      set(tx, c.tx);
      set(ty, c.ty);
    },
    [view, cw, ch, insets, scale, tx, ty],
  );

  /** Show a rectangle of the picture (picture points) as large as the view allows. */
  const fitToRect = useCallback(
    (rect: Rect, animate = true) => {
      if (!view) return;
      // Keep the assigned cache and its label clear of the destination row on short screens.
      const fitInsets = cacheTarget ? { ...insets, bottom: insets.bottom + 104 } : insets;
      const f = fitRect(rect, view, fitInsets, FIT_PAD);
      applyCamera({ ...f, scale: Math.min(limits.max, Math.max(limits.min, f.scale)) }, animate);
    },
    [view, insets, limits, applyCamera, cacheTarget],
  );

  /** Centre on one point at a working zoom. */
  const focusPoint = useCallback(
    ([x, y]: Pt, animate = true) => {
      if (!view) return;
      const s = Math.min(limits.max, Math.max(3, wholeFit.scale * 3));
      const cx = insets.left + (view.w - insets.left - insets.right) / 2;
      const cy = insets.top + (view.h - insets.top - insets.bottom) / 2;
      applyCamera({ scale: s, tx: cx - x * s, ty: cy - y * s }, animate);
    },
    [view, insets, limits, wholeFit.scale, applyCamera],
  );

  /** Where the plan sits on the picture, in picture points; null with nothing planned. */
  const planRect = useMemo((): Rect | null => {
    if (!frame || !view) return null;
    const pts = [
      ...allPoints(features.pieces),
      ...allPoints(features.caches),
      ...allPoints(features.hazardPoints),
      ...allPoints(features.hazardAreas),
    ].map(toPx);
    return boundsOf(pts);
  }, [frame, view, features, toPx]);

  /** The rectangle the first view shows: the piece in focus, the plan, or the whole picture. */
  const firstView = useMemo((): Rect => {
    const whole: Rect = { x: 0, y: 0, w: cw, h: ch };
    const focus = rings(features.pieces).filter((r) => r.props.highlight).flatMap((r) => r.ring);
    const cacheHl = features.caches.features.filter((f) => f.properties?.highlight).map((f) => (f.geometry as any).coordinates as LngLat);
    const hl = boundsOf([...focus, ...cacheHl].map(toPx));
    if (hl) return clipTo(withMinWidth(growRect(hl, 0.25, Math.max(cw, ch) * 0.02), cw * 0.08), whole);
    if (!planRect) return whole;
    // A plan that fills most of the picture shows the picture; a small block on a big sheet shows the block.
    if (planRect.w >= cw * WHOLE_PICTURE_SHARE || planRect.h >= ch * WHOLE_PICTURE_SHARE) return whole;
    return clipTo(withMinWidth(growRect(planRect, 0.35, Math.max(cw, ch) * 0.03), cw * 0.15), whole);
  }, [features, planRect, toPx, cw, ch]);

  const fitAll = useCallback(
    (animate = true) => {
      if (!frame) return;
      fitToRect(firstView, animate);
    },
    [frame, firstView, fitToRect],
  );
  /** The whole picture, edge to edge. */
  const fitWhole = useCallback(
    (animate = true) => {
      applyCamera(wholeFit, animate);
    },
    [applyCamera, wholeFit],
  );

  const fitted = useRef<'none' | 'whole' | 'plan'>('none');
  useEffect(() => {
    if (!view || !frame) return;
    const wantsPlan = !!planRect;
    if (fitted.current === 'none' || (fitted.current === 'whole' && wantsPlan && !touched.current)) {
      fitted.current = wantsPlan ? 'plan' : 'whole';
      if (startAtCache && cacheTarget) focusPoint(toPx(cacheTarget), false);
      else fitAll(false);
    }
  }, [view, frame, planRect, fitAll, focusPoint, toPx, startAtCache, cacheTarget]);

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  // ---- basemap tiles: which ones the camera shows ----
  const [tiles, setTiles] = useState<TileRef[]>([]);
  const refreshTiles = useCallback(() => {
    if (!frame || !view) return;
    const s = scale.value;
    if (!(s > 0)) return;
    const z = tileZoomFor(s, frame.mpu, bmMinZ, bmMaxZ);
    const win = { x0: -tx.value / s, y0: -ty.value / s, x1: (view.w - tx.value) / s, y1: (view.h - ty.value) / s };
    const next = byCentre(tilesInView(frame, z, win, 1, 80), frame, (win.x0 + win.x1) / 2, (win.y0 + win.y1) / 2);
    setTiles((prev) => (prev.length === next.length && prev.every((t, i) => t.z === next[i].z && t.x === next[i].x && t.y === next[i].y) ? prev : next));
  }, [frame, view, scale, tx, ty, bmMinZ, bmMaxZ]);
  useEffect(() => {
    refreshTiles();
  }, [refreshTiles]);
  const tileFrame = frame ? { ox: frame.ox, oy: frame.oy, mpu: frame.mpu } : null;
  const viewW = view?.w ?? 0;
  const viewH = view?.h ?? 0;
  useAnimatedReaction(
    () => {
      if (!tileFrame || !(viewW > 0)) return '';
      const s = scale.value;
      const z = tileZoomFor(s, tileFrame.mpu, bmMinZ, bmMaxZ);
      return viewKey(tileFrame.ox, tileFrame.oy, tileFrame.mpu, z, { x0: -tx.value / s, y0: -ty.value / s, x1: (viewW - tx.value) / s, y1: (viewH - ty.value) / s });
    },
    (cur, prev) => {
      if (cur !== prev && cur !== '') runOnJS(refreshTiles)();
    },
    [tileFrame?.ox, tileFrame?.oy, tileFrame?.mpu, viewW, viewH, refreshTiles, bmMinZ, bmMaxZ],
  );

  // ---- taps ----
  const screenToLngLat = (x: number, y: number): LngLat | null => {
    if (!frame) return null;
    return frame.fromPx([(x - tx.value) / scale.value, (y - ty.value) / scale.value]);
  };
  const toScreen = (ll: LngLat): Pt => {
    const [x, y] = toPx(ll);
    return [tx.value + x * scale.value, ty.value + y * scale.value];
  };

  const onTap = (x: number, y: number) => {
    const ll = screenToLngLat(x, y);
    if (!ll) return;
    switch (mode.kind) {
      case 'place-point':
        mode.onPlace(ll);
        return;
      case 'move-point':
        mode.onMove(ll);
        return;
      case 'draw-polygon':
        setDraft((d) => [...d, ll]);
        return;
      case 'edit-polygon': {
        const hit = pickHandle([x, y], editRing.map(toScreen), edgeMidpoints(editRing).map(toScreen), HIT_PX);
        const action = tapAction(ringEdit.state, hit, ll);
        if (action) ringEdit.dispatch(action);
        return;
      }
      default:
        break;
    }
    if (!onSelect && !onSelectSketch) return;
    // Points first (closest within reach), then areas.
    let best: { d: number; type: 'cache' | 'hazard' | 'pin'; id: string } | null = null;
    const consider = (fc: FC, type: 'cache' | 'hazard' | 'pin') => {
      for (const f of fc.features) {
        const [sx, sy] = toScreen((f.geometry as any).coordinates as LngLat);
        const d = Math.hypot(sx - x, sy - y);
        if (d <= HIT_PX && (!best || d < best.d)) best = { d, type, id: f.properties?.id };
      }
    };
    consider(pinFC, 'pin');
    consider(features.caches, 'cache');
    consider(features.hazardPoints, 'hazard');
    if (best) return onSelect?.({ type: (best as { type: 'cache' | 'hazard' | 'pin' }).type, id: (best as { id: string }).id });
    for (const { ring, props: p } of rings(features.hazardAreas)) if (pointInPolygon(ll, ring)) return onSelect?.({ type: 'hazard', id: p.id });
    if (onSelectSketch) {
      const label = features.sketchLabels.features.find(({ geometry, properties }) => {
        if (geometry.type !== 'Point') return false;
        const [sx, sy] = toScreen(geometry.coordinates as LngLat);
        return Math.abs(x - sx) < Math.max(HIT_PX, properties.label.length * 3) && Math.abs(y - sy) < HIT_PX / 2;
      });
      if (label) return onSelectSketch(label.properties.id);
      const line = features.sketchLines.features.find(({ geometry }) => geometry.type === 'LineString' &&
        geometry.coordinates.some((point, index, path) => index > 0 &&
          segDist([x, y], toScreen(path[index - 1] as LngLat), toScreen(point as LngLat)) <= HIT_PX / 2));
      if (line?.properties) return onSelectSketch(line.properties.id);
    }
    for (const { ring, props: p } of rings(features.pieces)) if (pointInPolygon(ll, ring)) return onSelect?.({ type: 'piece', id: p.id });
    onSelect?.(null);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .averageTouches(true)
    .onStart(() => {
      touched.current = true;
      start.current = { s: scale.value, x: tx.value, y: ty.value };
    })
    .onUpdate((e) => {
      tx.value = start.current.x + e.translationX;
      ty.value = start.current.y + e.translationY;
    });
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      touched.current = true;
      start.current = { s: scale.value, x: tx.value, y: ty.value };
    })
    .onUpdate((e) => {
      const s = Math.min(limits.max, Math.max(limits.min, start.current.s * e.scale));
      const k = s / start.current.s;
      // keep the point under the fingers still
      tx.value = e.focalX - (e.focalX - start.current.x) * k;
      ty.value = e.focalY - (e.focalY - start.current.y) * k;
      scale.value = s;
    });
  const doubleTap = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(2)
    .onEnd((e, ok) => {
      if (!ok || mode.kind !== 'view') return;
      const s = Math.min(limits.max, scale.value * 2);
      const k = s / scale.value;
      tx.value = withTiming(e.x - (e.x - tx.value) * k, { duration: 220 });
      ty.value = withTiming(e.y - (e.y - ty.value) * k, { duration: 220 });
      scale.value = withTiming(s, { duration: 220 });
    });
  const tap = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(400)
    .onEnd((e, ok) => {
      if (ok) onTap(e.x, e.y);
    });
  const freehand = mode.kind === 'draw-freehand';
  const openStroke = freehand && !!mode.open;
  const lastScreen = useRef<Pt>([0, 0]);
  const toContent = (x: number, y: number): Pt => [(x - tx.value) / scale.value, (y - ty.value) / scale.value];
  const finishLasso = () => {
    const pts = lassoRef.current;
    lassoRef.current = [];
    const ring = openStroke
      ? strokeToLine(pts, 2.5 / scale.value, 8 / scale.value)
      : lassoToRing(pts, 2.5 / scale.value, 24 / scale.value);
    if (!ring || !frame || mode.kind !== 'draw-freehand') {
      setLasso([]);
      if (pts.length) setLassoHint(openStroke ? 'Drag a longer line.' : 'Too small. Drag around the whole area.');
      return;
    }
    const lls = ring.map((p) => frame.fromPx(p));
    if (!lls.every(isValidLngLat)) {
      setLasso([]);
      setLassoHint('Could not place the drawing. Try again.');
      return;
    }
    setLasso(ring);
    setLassoHint(null);
    mode.onDone(lls);
  };
  const lassoGesture = Gesture.Pan()
    .runOnJS(true)
    .maxPointers(1)
    .minDistance(4)
    .onStart((e) => {
      lastScreen.current = [e.x, e.y];
      lassoRef.current = [toContent(e.x, e.y)];
      setLasso(lassoRef.current);
      setLassoHint(null);
    })
    .onUpdate((e) => {
      const [lx, ly] = lastScreen.current;
      if (Math.hypot(e.x - lx, e.y - ly) < 3) return;
      lastScreen.current = [e.x, e.y];
      lassoRef.current = [...lassoRef.current, toContent(e.x, e.y)];
      setLasso(lassoRef.current);
    })
    .onEnd((event, success) => {
      if (success) {
        lassoRef.current = [...lassoRef.current, toContent(event.x, event.y)];
        finishLasso();
      }
    })
    .onFinalize((_event, success) => {
      if (!success) {
        lassoRef.current = [];
        setLasso([]);
      }
    });
  const twoFingerPan = Gesture.Pan()
    .runOnJS(true)
    .minPointers(2)
    .averageTouches(true)
    .onStart(() => {
      touched.current = true;
      start.current = { s: scale.value, x: tx.value, y: ty.value };
    })
    .onUpdate((e) => {
      tx.value = start.current.x + e.translationX;
      ty.value = start.current.y + e.translationY;
    });
  useEffect(() => {
    if (!freehand) {
      setLasso([]);
      setLassoHint(null);
    }
  }, [freehand]);
  const gesture = freehand
    ? Gesture.Race(Gesture.Simultaneous(twoFingerPan, pinch), lassoGesture)
    // In editing modes, consecutive taps are separate vertices, never a zoom gesture.
    : Gesture.Simultaneous(pan, pinch, mode.kind === 'view' ? Gesture.Exclusive(doubleTap, tap) : tap);

  // ---- GPS ----
  const me = showUserLocation ? loc.position : null;
  const mePx = me && frame ? frame.toPx(me) : null;
  /** Genuinely away from the map: further than half the map's size beyond its edge. The basemap still shows the dot nearer than that. */
  const offMap = !!mePx && !!frame && (mePx[0] < -frame.w * 0.5 || mePx[0] > frame.w * 1.5 || mePx[1] < -frame.h * 0.5 || mePx[1] > frame.h * 1.5);
  const centerOnMe = () => {
    if (!me || !view) return;
    const [x, y] = toPx(me);
    const s = Math.max(scale.value, 3, wholeFit.scale * 3);
    scale.value = withTiming(s, { duration: 260 });
    tx.value = withTiming(insets.left + (view.w - insets.left - insets.right) / 2 - x * s, { duration: 260 });
    ty.value = withTiming(insets.top + (view.h - insets.top - insets.bottom) / 2 - y * s, { duration: 260 });
  };
  const mapCentre = frame ? frame.fromPx([frame.w / 2, frame.h / 2]) : null;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!view || Math.abs(view.w - width) > 1 || Math.abs(view.h - height) > 1) setView({ w: width, h: height });
  };

  const drawing = mode.kind === 'draw-polygon';
  const editing = mode.kind === 'edit-polygon';

  // ---- labels: which names fit without piling up ----
  const cam = { scale, tx, ty, fit: fitSv };
  const ik = markerScale(zoom, wholeFit.scale, ICON_MIN_K);
  const lk = markerScale(zoom, wholeFit.scale, LABEL_MIN_K);
  const labelItems = useMemo((): LabelItem[] => {
    if (!frame) return [];
    const out: LabelItem[] = [];
    for (const { ring, props: p } of rings(features.pieces)) {
      const c = ring.reduce<Pt>((a, q) => [a[0] + q[0] / ring.length, a[1] + q[1] / ring.length], [0, 0]) as LngLat;
      const b = boundsOf(ring.map(toPx));
      out.push({ id: `p:${p.id}`, kind: 'piece', at: toPx(c), text: String(p.name ?? ''), hl: !!p.highlight, size: b ? [b.w, b.h] : undefined, size1: 20 });
    }
    for (const { geometry, properties } of features.sketchLabels.features) {
      if (geometry.type === 'Point') out.push({ id: `s:${properties.id}`, kind: 'sketch', at: toPx(geometry.coordinates as LngLat), text: String(properties.label ?? ''), hl: !!properties.highlight, size1: 20 });
    }
    for (const f of features.caches.features) {
      const text = String(f.properties?.label ?? '');
      out.push({ id: `c:${f.properties?.id}`, kind: 'cache', at: toPx((f.geometry as any).coordinates), text, hl: !!f.properties?.highlight, size1: 16 * Math.max(1, text.split('\n').length) });
    }
    return out;
  }, [frame, features, toPx]);

  const shownLabels = useMemo(() => {
    const boxes: LabelBox[] = [];
    const icon = (id: string, at: Pt, px: number) => boxes.push({ id, x: at[0] * zoom - (px * ik) / 2, y: at[1] * zoom - (px * ik) / 2, w: px * ik, h: px * ik, priority: 1000 });
    for (const f of features.caches.features) icon(`ic:${f.properties?.id}`, toPx((f.geometry as any).coordinates), f.properties?.highlight ? CACHE_HL_PX : CACHE_PX);
    for (const f of features.hazardPoints.features) icon(`ih:${f.properties?.id}`, toPx((f.geometry as any).coordinates), HAZARD_PX);
    for (const f of pinFC.features) icon(`ip:${f.properties?.id}`, toPx((f.geometry as any).coordinates), PIN_PX);
    for (const l of labelItems) {
      const lines = l.text.split('\n');
      const w = (Math.max(...lines.map((t) => t.length), 1) * 7 + 12) * lk;
      const h = l.size1 * lk;
      // A piece name that is wider than the piece itself would only cover its neighbours.
      if (l.kind === 'piece' && !l.hl && l.size && l.size[0] * zoom < w * 0.7 && l.size[1] * zoom < w * 0.7) continue;
      const below = l.kind === 'cache' ? ((l.hl ? CACHE_HL_PX : CACHE_PX) / 2) * ik + 2 : -h / 2;
      boxes.push({ id: l.id, x: l.at[0] * zoom - w / 2, y: l.at[1] * zoom + below, w, h, priority: l.hl ? 2000 : l.kind === 'piece' ? 60 : l.kind === 'cache' ? 50 : l.kind === 'sketch' ? 30 : 10 });
    }
    return declutterLabels(boxes);
  }, [labelItems, features, pinFC, toPx, zoom, ik, lk]);

  /** Scale bar: a round distance that fits in about 110 points at the current zoom. */
  const bar = useMemo(() => {
    if (!frame) return null;
    const metresPerPoint = (frame.mpu * frame.groundPerMerc) / Math.max(zoom, 1e-6);
    const dist = niceDistance(metresPerPoint * 110);
    return dist > 0 ? { width: Math.round(dist / metresPerPoint), label: formatDistance(dist) } : null;
  }, [frame, zoom]);

  /** Zoom about the middle of the part of the view the screen leaves free. */
  const zoomBy = (factor: number) => {
    if (!view) return;
    const s = Math.min(limits.max, Math.max(limits.min, scale.value * factor));
    const k = s / scale.value;
    const cx = insets.left + (view.w - insets.left - insets.right) / 2;
    const cy = insets.top + (view.h - insets.top - insets.bottom) / 2;
    applyCamera({ scale: s, tx: cx - (cx - tx.value) * k, ty: cy - (cy - ty.value) * k }, true);
  };

  if (!corners) {
    return (
      <View style={[styles.wrap, styles.empty, { backgroundColor: day.surface, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }, style]}>
        <Ionicons name="map-outline" size={42} color={day.textFaint} />
        <Text style={[styles.emptyTitle, { color: day.text }]}>{imgFailed ? 'Map image unavailable' : 'No map for this block yet'}</Text>
        <Text style={[styles.emptyBody, { color: day.textMuted }]}>
          {props.onOpenLayers
            ? 'Add a map layer to place caches, draw pieces and mark hazards.'
            : 'Ask your crew boss for a plan file that includes the block map.'}
        </Text>
        {mode.kind === 'draw-freehand' || mode.kind === 'draw-polygon' || mode.kind === 'edit-polygon' ? (
          <Pressable accessibilityRole="button" onPress={mode.onCancel} style={[ctl.emptyAction, { backgroundColor: day.surfaceRaised }]}>
            <Text style={ctl.bannerText}>Cancel drawing</Text>
          </Pressable>
        ) : props.onOpenLayers && mode.kind === 'view' ? (
          <Pressable accessibilityRole="button" onPress={props.onOpenLayers} style={({ pressed }) => [ctl.emptyAction, ctl.barPrimary, pressed && ctl.pressed]}>
            <Ionicons name="layers-outline" size={21} color={day.primaryText} />
            <Text style={[ctl.barText, ctl.barTextPrimary]}>Open map layers</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  /** Line widths in screen points: the picture is scaled, so divide by the zoom (works without vectorEffect). */
  const sw = (px: number) => px / zoom;
  const poly = (ring: LngLat[]) => ring.map((p) => toPx(p).map((v) => v.toFixed(1)).join(',')).join(' ');

  return (
    <View style={[styles.wrap, style]} onLayout={onLayout}>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          <Animated.View style={[styles.content, { width: cw, height: ch }, contentStyle]}>
            {frame ? <TileLayer src={basemap} frame={frame} tiles={tiles} /> : null}
            {frame && picture && !imgFailed ? (
              <Image
                source={{ uri: picture.imageUri }}
                resizeMode="stretch"
                onError={() => setImgFailed(true)}
                style={[styles.picture, { left: frame.quad[0][0], top: frame.quad[0][1], width: frame.pic.w, height: frame.pic.h, transform: [{ rotate: `${frame.pic.rotation}rad` }] }]}
              />
            ) : null}
            {/* At night the map picture is dimmed so it isn't the brightest thing on the screen; marks stay full strength. */}
            {scheme === 'dark' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.nightDim]} /> : null}
            <Svg width={cw} height={ch} style={StyleSheet.absoluteFill}>
              {vectors.flatMap((v) =>
                rings(v.geojson as FC).map((r, i) => (
                  <Polygon key={`${v.id}-${i}`} points={poly(r.ring)} fill="none" stroke={COLORS.vector} strokeOpacity={0.75} strokeWidth={sw(2)} strokeDasharray={`${sw(6)} ${sw(4)}`} />
                )),
              )}
              {rings(ghost.polygons).map((r, i) => (
                <Polygon key={`g${i}`} points={poly(r.ring)} fill="none" stroke={COLORS.ghost} strokeWidth={sw(2)} strokeDasharray={`${sw(4)} ${sw(4)}`} />
              ))}
              {rings(features.pieces).map(({ ring, props: p }) => (
                <React.Fragment key={p.id}>
                  {/* The picked piece: a white halo under a flagging-tape edge, as on the website's map. */}
                  {p.highlight ? (
                    <Polygon points={poly(ring)} fill="none" stroke={COLORS.highlightHalo} strokeOpacity={0.9} strokeWidth={sw(7)} strokeLinejoin="round" />
                  ) : null}
                  <Polygon
                    points={poly(ring)}
                    fill={p.fillColor}
                    fillOpacity={p.fillOpacity}
                    stroke={p.lineColor}
                    strokeWidth={sw(p.highlight ? 3.5 : 2.5)}
                    strokeLinejoin="round"
                  />
                </React.Fragment>
              ))}
              {rings(features.hazardAreas).map(({ ring, props: p }) => (
                <Polygon key={p.id} points={poly(ring)} fill={COLORS.hazardAreaFill} fillOpacity={0.25} stroke={COLORS.hazardAreaLine} strokeWidth={sw(2)} />
              ))}
              {features.sketchLines.features.map(({ geometry, properties }, index) => geometry.type === 'LineString' ? (
                <Polyline key={`${properties.id}-${index}`} points={poly(geometry.coordinates as LngLat[])}
                  fill="none" stroke={properties.color} strokeWidth={sw(properties.lineWidth)}
                  strokeLinecap="round" strokeLinejoin="round" />
              ) : null)}
              {lasso.length > 1 ? (
                <Polyline
                  points={lasso.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
                  fill={openStroke ? 'none' : COLORS.draft}
                  fillOpacity={0.15}
                  stroke={COLORS.draft}
                  strokeWidth={sw(3)}
                  strokeLinejoin="round"
                />
              ) : null}
              {draft.length > 1 ? (
                <Polyline points={poly(draft.length > 2 ? [...draft, draft[0]] : draft)} fill={draft.length > 2 ? COLORS.draft : 'none'} fillOpacity={0.15} stroke={COLORS.draft} strokeWidth={sw(3)} />
              ) : null}
              {editing && editRing.length > 1 ? (
                <Polygon points={poly(editRing)} fill={COLORS.draft} fillOpacity={0.15} stroke={ringEdit.crosses ? COLORS.hazardAreaLine : COLORS.draft} strokeWidth={sw(3)} />
              ) : null}
            </Svg>
          </Animated.View>

          {/* Markers stay a readable size: smaller on the whole-map view, full size once zoomed in, never bigger. */}
          {labelItems.filter((l) => l.kind === 'piece' && shownLabels.has(l.id)).map((l) => (
            <Marker key={l.id} at={l.at} {...cam} minK={LABEL_MIN_K} h={20}>
              <Text style={[styles.pieceLabel, l.hl && styles.pieceLabelHl]} numberOfLines={1}>{l.text}</Text>
            </Marker>
          ))}
          {labelItems.filter((l) => l.kind === 'sketch' && shownLabels.has(l.id)).map((l) => (
            <Marker key={l.id} at={l.at} {...cam} minK={LABEL_MIN_K} h={20}>
              <Text style={[styles.pieceLabel, l.hl && styles.pieceLabelHl]} numberOfLines={1}>{l.text}</Text>
            </Marker>
          ))}
          {features.hazardPoints.features.map((f) => (
            <Marker key={f.properties?.id} at={toPx((f.geometry as any).coordinates)} {...cam} minK={ICON_MIN_K} h={HAZARD_PX}>
              <View style={[styles.dot, { backgroundColor: COLORS.hazardPoint }]}>
                <Ionicons name="warning" size={12} color="#fff" />
              </View>
            </Marker>
          ))}
          {features.caches.features.map((f) => {
            const hl = !!f.properties?.highlight;
            const id = `c:${f.properties?.id}`;
            const at = toPx((f.geometry as any).coordinates);
            const size = hl ? CACHE_HL_PX : CACHE_PX;
            return (
              <React.Fragment key={f.properties?.id}>
                <Marker at={at} {...cam} minK={ICON_MIN_K} h={size}>
                  <CacheFlag highlighted={hl} />
                </Marker>
                {shownLabels.has(id) ? (
                  <Marker at={at} {...cam} minK={LABEL_MIN_K} dy={(size / 2) * ik + 2}>
                    <Text style={styles.markerLabel} numberOfLines={2}>{f.properties?.label}</Text>
                  </Marker>
                ) : null}
              </React.Fragment>
            );
          })}
          {pinFC.features.map((f) => (
            <Marker key={f.properties?.id} at={toPx((f.geometry as any).coordinates)} {...cam} minK={ICON_MIN_K} h={PIN_PX}>
              <View
                style={[
                  styles.pin,
                  { backgroundColor: f.properties?.tone === 'danger' ? COLORS.pinDanger : f.properties?.tone === 'request' ? COLORS.pinRequest : COLORS.pinInfo },
                  f.properties?.resolved && styles.resolved,
                ]}
              >
                <Ionicons name="flag" size={12} color="#fff" />
              </View>
            </Marker>
          ))}
          {draft.map((p, i) => (
            <Marker key={`d${i}`} at={toPx(p)} {...cam} minK={0.9} h={i === 0 ? 24 : 18}>
              <View style={[styles.vertex, i === 0 && styles.vertexFirst]} />
            </Marker>
          ))}
          {editing
            ? edgeMidpoints(editRing).map((p, i) => (
                <Marker key={`m${i}`} at={toPx(p)} {...cam} minK={0.9} h={20}>
                  <View style={styles.midHandle}>
                    <Ionicons name="add" size={14} color={COLORS.draft} />
                  </View>
                </Marker>
              ))
            : null}
          {editing
            ? editRing.map((p, i) => (
                <Marker key={`e${i}`} at={toPx(p)} {...cam} minK={0.9} h={i === ringEdit.state.sel ? 30 : 22}>
                  <View style={[styles.vertex, styles.editVertex, i === ringEdit.state.sel && styles.vertexPicked]} />
                </Marker>
              ))
            : null}
          {me && mePx && !offMap ? (
            <Marker at={toPx(me)} {...cam} minK={0.8} h={ME_HALO_PX}>
              <View style={styles.meHalo}>
                <View style={styles.me} />
              </View>
            </Marker>
          ) : null}
        </View>
      </GestureDetector>

      {drawing || freehand || editing ? (
        <View style={[ctl.banner, { top: insets.top + 10 }]} pointerEvents="none">
          <Text style={ctl.bannerText}>
            {freehand
              ? lassoHint ?? (openStroke ? 'Drag to draw a line. Two fingers move the map.' : 'Drag around the area. Two fingers move the map.')
              : editing
                ? ringEdit.hint
                : drawHint(draft)}
          </Text>
        </View>
      ) : mode.kind === 'view' && offMap && me && mapCentre ? (
        <View style={[ctl.chip, { top: insets.top + 10 }]} pointerEvents="none">
          <Ionicons name="navigate-outline" size={14} color={day.textMuted} />
          <Text style={ctl.chipText}>{formatFar(distanceM(me, mapCentre))} away</Text>
        </View>
      ) : null}

      {/* Keep the map clear above one row of destinations. Drawing owns the bottom edge. */}
      {!drawing && !editing && mode.kind !== 'draw-freehand' && (
        <View style={[ctl.destinations, { marginBottom: insets.bottom + 34 }]}>
          {cacheTarget ? <RoundButton icon="flag-outline" caption="My cache" label="Center on my assigned cache" onPress={() => focusPoint(toPx(cacheTarget))} /> : null}
          {planRect && firstView.w < cw * 0.98 ? <RoundButton icon="contract-outline" caption="Plan" label="Zoom to the plan" onPress={() => fitAll(true)} /> : null}
          <RoundButton icon="scan-outline" caption="Whole map" label="Show whole map" onPress={() => fitWhole(true)} />
          {showUserLocation ? <RoundButton icon="locate" caption="Me" label="Center on me" disabled={!me || offMap} onPress={centerOnMe} /> : null}
        </View>
      )}
      {/* While drawing or moving corners the bar owns the bottom edge; pinch still zooms. */}
      {!drawing && !editing && mode.kind !== 'draw-freehand' ? (
      <View style={[ctl.zoom, { marginBottom: insets.bottom + 34 }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" hitSlop={4} onPress={() => zoomBy(1.8)} style={({ pressed }) => [ctl.zoomBtn, pressed && ctl.pressed]}>
          <Ionicons name="add" size={24} color={day.text} />
        </Pressable>
        <View style={ctl.zoomDivider} />
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" hitSlop={4} onPress={() => zoomBy(1 / 1.8)} style={({ pressed }) => [ctl.zoomBtn, pressed && ctl.pressed]}>
          <Ionicons name="remove" size={24} color={day.text} />
        </Pressable>
      </View>
      ) : null}
      {bar ? (
        <View style={[ctl.scale, { marginBottom: insets.bottom + 10 }]} pointerEvents="none">
          <View style={[ctl.scaleLine, { width: bar.width }]} />
          <Text style={ctl.scaleText}>{bar.label}</Text>
        </View>
      ) : null}
      <View style={[ctl.credit, { marginBottom: insets.bottom + 6 }]} pointerEvents="none">
        <Text style={ctl.creditText}>{basemap.attribution}</Text>
      </View>

      {mode.kind === 'draw-freehand' ? (
        <View style={[ctl.drawBar, { marginBottom: insets.bottom }]} pointerEvents="box-none">
          <BarButton label="Cancel" onPress={() => { lassoRef.current = []; setLasso([]); mode.onCancel(); }} />
        </View>
      ) : null}

      {drawing ? (
        <View style={[ctl.drawBar, { marginBottom: insets.bottom }]} pointerEvents="box-none">
          <BarButton label="Cancel" onPress={() => { setDraft([]); mode.onCancel(); }} />
          <BarButton label="Undo" disabled={draft.length === 0} onPress={() => setDraft((d) => d.slice(0, -1))} />
          <BarButton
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

      {mode.kind === 'edit-polygon' ? (
        <View style={[ctl.drawBar, { marginBottom: insets.bottom }]} pointerEvents="box-none">
          <BarButton label="Cancel" onPress={mode.onCancel} />
          <BarButton label="Undo" disabled={ringEdit.state.past.length === 0} onPress={() => ringEdit.dispatch({ type: 'undo' })} />
          {ringEdit.state.sel !== null ? (
            <BarButton label="Delete" disabled={!ringEdit.canDelete} onPress={() => ringEdit.dispatch({ type: 'delete' })} />
          ) : (
            <BarButton label="Redo" disabled={ringEdit.state.future.length === 0} onPress={() => ringEdit.dispatch({ type: 'redo' })} />
          )}
          <BarButton label="Done" primary disabled={!ringEdit.canDone} onPress={() => mode.onDone(editRing)} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * A view pinned to a map point. It does not scale with the picture: it is `minK` of its design size
 * on the whole-map view, growing to full size when zoomed in, never larger. `h` centres it on the
 * point; `dy` puts its top edge that far below the point instead.
 */
/**
 * A cache as it is marked in the bush: a strip of pink flagging tape on a stake, on a bone disc with
 * a dark edge so it stands off any map. The picked cache gets a tape-pink ring and a bigger disc.
 */
function CacheFlag({ highlighted }: { highlighted: boolean }) {
  const k = highlighted ? CACHE_HL_PX / CACHE_PX : 1;
  return (
    <View style={[styles.cache, highlighted && styles.cacheHl]}>
      <View style={[styles.flagPole, { height: 16 * k, width: 2.5 * k, left: 6 * k, top: 3 * k }]} />
      <View style={[styles.flagTape, { width: 11 * k, height: 7 * k, left: 8 * k, top: 4 * k, borderWidth: 1.25 * k }]} />
    </View>
  );
}

function Marker({ at, scale, tx, ty, fit, children, minK, h, dy }: { at: Pt; scale: SharedValue<number>; tx: SharedValue<number>; ty: SharedValue<number>; fit: SharedValue<number>; children: React.ReactNode; minK: number; h?: number; dy?: number }) {
  const [x, y] = at;
  const st = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value + x * scale.value },
      { translateY: ty.value + y * scale.value },
      { scale: markerScale(scale.value, fit.value, minK) },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.markerAnchor, st]}>
      <View style={[styles.markerInner, { top: dy ?? -(h ?? 0) / 2 }]}>{children}</View>
    </Animated.View>
  );
}

/** A map control with a short word under its icon, so nobody has to guess what it does. */
function RoundButton({ icon, caption, label, onPress, disabled }: { icon: React.ComponentProps<typeof Ionicons>['name']; caption: string; label: string; onPress: () => void; disabled?: boolean }) {
  const ctl = useCtl();
  const day = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} accessibilityState={{ disabled }} style={({ pressed }) => [ctl.round, disabled && ctl.disabled, pressed && ctl.pressed]}>
      <Ionicons name={icon} size={22} color={day.text} />
      <Text style={ctl.roundCaption} numberOfLines={1}>{caption}</Text>
    </Pressable>
  );
}

function BarButton({ label, onPress, disabled, primary }: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  const ctl = useCtl();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed }) => [ctl.bar, primary && ctl.barPrimary, disabled && ctl.disabled, pressed && ctl.pressed]}>
      <Text style={[ctl.barText, primary && ctl.barTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

/** Controls laid over the map follow day/night; the map picture and its markers stay as they are. */
const useCtl = makeStyles((c) => ({
  emptyAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm, minHeight: 56, paddingHorizontal: spacing.xl, borderRadius: radii.control, borderWidth: 1.5, borderColor: c.border },
  banner: { position: 'absolute', left: spacing.lg, right: spacing.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderLight, borderRadius: radii.control, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bannerText: { color: c.text, fontSize: font.body, fontWeight: '700' },
  chip: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderLight, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: c.text, fontSize: 15, fontWeight: '700' },
  destinations: { position: 'absolute', left: spacing.md, bottom: spacing.sm, flexDirection: 'row', borderRadius: radii.pill, backgroundColor: c.bg, borderWidth: 2, borderColor: c.border, overflow: 'hidden' },
  round: { minWidth: 64, minHeight: touch.min, paddingHorizontal: 6, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  roundCaption: { color: c.text, fontSize: 12, fontWeight: '700', marginTop: 1 },
  zoom: { position: 'absolute', right: spacing.md, bottom: spacing.sm, borderRadius: radii.pill, backgroundColor: c.bg, borderWidth: 2, borderColor: c.border, overflow: 'hidden' },
  zoomBtn: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  zoomDivider: { height: 1, backgroundColor: c.border, marginHorizontal: 8 },
  scale: { position: 'absolute', left: spacing.md, bottom: spacing.sm, flexDirection: 'row', alignItems: 'flex-end', gap: 6, backgroundColor: '#fff', padding: 3, borderRadius: 4 },
  scaleLine: { height: 7, borderWidth: 2, borderTopWidth: 0, borderColor: '#222', backgroundColor: 'transparent' },
  scaleText: { fontSize: 11, fontWeight: '700', color: '#222', textShadowColor: 'rgba(255,255,255,0.9)', textShadowRadius: 3 },
  credit: { position: 'absolute', right: spacing.md, bottom: spacing.sm, backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 4, paddingHorizontal: 4 },
  creditText: { fontSize: 9, color: '#333' },
  drawBar: { position: 'absolute', left: spacing.lg, right: 72, bottom: 38, flexDirection: 'row', gap: spacing.sm },
  bar: { flex: 1, minHeight: 56, borderRadius: radii.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderLight, alignItems: 'center', justifyContent: 'center' },
  barPrimary: { backgroundColor: c.primary, borderColor: c.primaryInk },
  barText: { color: c.text, fontSize: font.body, fontWeight: '700' },
  barTextPrimary: { color: c.primaryText },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.75 },
}));

const styles = StyleSheet.create({
  nightDim: { backgroundColor: 'rgba(0,0,0,0.3)' },
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: palettes.day.surface },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl, backgroundColor: colors.surface },
  emptyTitle: { fontSize: font.large, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptyBody: { fontSize: font.body, color: colors.textMuted, textAlign: 'center' },
  content: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  picture: { position: 'absolute', transformOrigin: 'top left' },
  markerAnchor: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'visible' },
  markerInner: { position: 'absolute', width: 160, left: -80, top: 0, alignItems: 'center' },
  cache: { width: CACHE_PX, height: CACHE_PX, borderRadius: CACHE_PX / 2, backgroundColor: COLORS.labelHalo, borderWidth: 2, borderColor: COLORS.cacheStroke },
  cacheHl: { width: CACHE_HL_PX, height: CACHE_HL_PX, borderRadius: CACHE_HL_PX / 2, borderWidth: 3, borderColor: COLORS.highlightLine },
  flagPole: { position: 'absolute', backgroundColor: COLORS.cachePole, borderRadius: 1 },
  flagTape: { position: 'absolute', backgroundColor: COLORS.cache, borderColor: COLORS.cacheStroke, borderRadius: 1, transform: [{ rotate: '-8deg' }] },
  markerLabel: { fontFamily: fonts.body, fontSize: 12, fontWeight: '700', color: COLORS.labelText, backgroundColor: 'rgba(238,234,223,0.92)', paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden', textAlign: 'center' },
  /** Piece names in the website's condensed face, on a bone label like the demo map's halo. */
  pieceLabel: { fontFamily: fonts.display, fontSize: 15, fontWeight: '800', letterSpacing: 0.3, color: COLORS.labelText, backgroundColor: 'rgba(238,234,223,0.92)', paddingHorizontal: 6, paddingVertical: 0, borderRadius: 6, overflow: 'hidden' },
  pieceLabelHl: { backgroundColor: '#fff', fontSize: 17, borderWidth: 1.5, borderColor: COLORS.highlightLine },
  dot: { width: HAZARD_PX, height: HAZARD_PX, borderRadius: HAZARD_PX / 2, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pin: { width: PIN_PX, height: PIN_PX, borderRadius: PIN_PX / 2, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  resolved: { opacity: 0.45 },
  vertex: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', borderWidth: 3, borderColor: COLORS.draft },
  vertexFirst: { width: 24, height: 24, borderRadius: 12 },
  editVertex: { width: 22, height: 22, borderRadius: 11 },
  vertexPicked: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.draft, borderColor: '#fff' },
  midHandle: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1.5, borderColor: COLORS.draft, alignItems: 'center', justifyContent: 'center', opacity: 0.9 },
  meHalo: { width: ME_HALO_PX, height: ME_HALO_PX, borderRadius: ME_HALO_PX / 2, backgroundColor: 'rgba(10,132,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  me: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#0A84FF', borderWidth: 3, borderColor: '#fff' },
});
