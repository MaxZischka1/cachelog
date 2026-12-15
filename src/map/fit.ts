/**
 * Camera maths for the picture map. Pure: fit a rectangle of the picture to the screen, zoom
 * limits that depend on how big the picture is, marker sizes that stay proportionate, and label
 * decluttering so names never pile up on each other.
 */

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Camera {
  scale: number;
  tx: number;
  ty: number;
}

/**
 * Scale and translation that show `rect` (in picture units) as large as possible inside the view,
 * minus `insets` (parts the screen covers with its own controls) and `pad` on every side, centred
 * in what is left. Never returns NaN, whatever the sizes.
 */
export function fitRect(rect: Rect, view: { w: number; h: number }, insets: Insets, pad: number): Camera {
  const left = insets.left + pad;
  const top = insets.top + pad;
  const availW = Math.max(1, view.w - insets.left - insets.right - pad * 2);
  const availH = Math.max(1, view.h - insets.top - insets.bottom - pad * 2);
  const scale = Math.min(availW / Math.max(rect.w, 1e-6), availH / Math.max(rect.h, 1e-6));
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const cx = left + availW / 2;
  const cy = top + availH / 2;
  return { scale: s, tx: cx - (rect.x + rect.w / 2) * s, ty: cy - (rect.y + rect.h / 2) * s };
}

/** Zoom limits relative to the scale that fits the whole picture: a bit less, and deep zoom. */
export function zoomLimits(fitScale: number): { min: number; max: number } {
  const f = Number.isFinite(fitScale) && fitScale > 0 ? fitScale : 1;
  return { min: f * 0.7, max: Math.max(14, f * 16) };
}

/**
 * Marker size factor: `minK` on the whole-map view, growing to 1 by the time the picture is zoomed
 * to four times that, and never above 1, so a marker never gets bigger than its design size.
 */
export function markerScale(scale: number, fitScale: number, minK: number): number {
  'worklet';
  if (!(fitScale > 0)) return 1;
  const t = Math.min(1, Math.max(0, (scale / fitScale - 1) / 3));
  return minK + (1 - minK) * t;
}

export interface LabelBox extends Rect {
  id: string;
  /** Higher stays when two labels overlap. */
  priority: number;
}

/** The ids of the labels to show: highest priority first, a label that overlaps a kept one is dropped. */
export function declutterLabels(labels: LabelBox[]): Set<string> {
  const order = labels.map((l, i) => ({ l, i })).sort((a, b) => b.l.priority - a.l.priority || a.i - b.i);
  const kept: LabelBox[] = [];
  for (const { l } of order) {
    const clash = kept.some((k) => l.x < k.x + k.w && k.x < l.x + l.w && l.y < k.y + k.h && k.y < l.y + l.h);
    if (!clash) kept.push(l);
  }
  const ids = new Set(kept.map((k) => k.id));
  // Return in input order so callers and tests see a stable result.
  return new Set(labels.filter((l) => ids.has(l.id)).map((l) => l.id));
}

/**
 * Keep the picture on screen. A picture that fits the free part of the view (the view minus
 * `insets`) is centred there; one that is bigger never leaves a gap at the edges of the view.
 */
export function clampCamera(
  cam: Camera,
  content: { w: number; h: number },
  view: { w: number; h: number },
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 },
): Camera {
  const axis = (t: number, size: number, full: number, start: number, end: number) => {
    const total = size * cam.scale;
    const free = full - start - end;
    if (total <= free) return start + (free - total) / 2;
    if (total <= full) return Math.min(full - total, Math.max(0, t));
    return Math.min(0, Math.max(full - total, t));
  };
  return {
    scale: cam.scale,
    tx: axis(cam.tx, content.w, view.w, insets.left, insets.right),
    ty: axis(cam.ty, content.h, view.h, insets.top, insets.bottom),
  };
}
