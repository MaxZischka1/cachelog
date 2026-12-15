import { zoomLimits } from './fit';
import { looseCamera, mapZoomLimits } from './loose';

describe('looseCamera', () => {
  const content = { w: 400, h: 600 };
  const view = { w: 400, h: 800 };
  it('leaves a camera that shows the picture alone', () => {
    expect(looseCamera({ scale: 1, tx: 30, ty: -120 }, content, view)).toEqual({ scale: 1, tx: 30, ty: -120 });
  });
  it('lets the picture drift but keeps a share of it on screen', () => {
    expect(looseCamera({ scale: 1, tx: -9999, ty: 0 }, content, view).tx + 400).toBeCloseTo(120);
    expect(looseCamera({ scale: 1, tx: 9999, ty: 0 }, content, view).tx).toBeCloseTo(280);
    expect(looseCamera({ scale: 1, tx: 0, ty: 9999 }, content, view).ty).toBeCloseTo(800 - 180);
  });
  it('respects insets', () => {
    const c = looseCamera({ scale: 1, tx: 0, ty: -9999 }, content, view, { top: 100, right: 0, bottom: 100, left: 0 });
    expect(c.ty + 600).toBeCloseTo(100 + 180);
  });
  it('keeps a zoomed-in picture covering part of the free view', () => {
    expect(looseCamera({ scale: 4, tx: -99999, ty: 0 }, content, view).tx + 1600).toBeGreaterThan(0);
  });
  it('never returns NaN', () => {
    expect(Number.isFinite(looseCamera({ scale: 1, tx: NaN, ty: 0 }, content, view).tx)).toBe(true);
  });
});

describe('mapZoomLimits', () => {
  it('goes further out than the picture limits and deeper in', () => {
    expect(mapZoomLimits(1).min).toBeLessThan(zoomLimits(1).min);
    expect(mapZoomLimits(1).max).toBeGreaterThanOrEqual(zoomLimits(1).max);
    expect(mapZoomLimits(0)).toEqual(mapZoomLimits(1));
  });
});
