/**
 * Camera limits for a map with a basemap around the picture. Pure.
 */
import type { Camera, Insets } from './fit';

/**
 * The view can go anywhere, but at least `keep` (a share, default 30%) of the picture, or of the
 * free part of the view if that is smaller, stays inside the free part of the view, so the map can
 * never be lost off screen.
 */
export function looseCamera(
  cam: Camera,
  content: { w: number; h: number },
  view: { w: number; h: number },
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 },
  keep = 0.3,
): Camera {
  const axis = (t: number, size: number, full: number, start: number, end: number) => {
    const total = size * cam.scale;
    const free = Math.max(1, full - start - end);
    const k = Math.min(total, free) * keep;
    const v = Number.isFinite(t) ? t : 0;
    return Math.min(full - end - k, Math.max(start + k - total, v));
  };
  return {
    scale: cam.scale,
    tx: axis(cam.tx, content.w, view.w, insets.left, insets.right),
    ty: axis(cam.ty, content.h, view.h, insets.top, insets.bottom),
  };
}

/** Zoom limits when a basemap surrounds the picture: far enough out to see the neighbourhood, deep enough to stand on a cache. */
export function mapZoomLimits(fitScale: number): { min: number; max: number } {
  const f = Number.isFinite(fitScale) && fitScale > 0 ? fitScale : 1;
  return { min: f * 0.25, max: Math.max(14, f * 24) };
}
