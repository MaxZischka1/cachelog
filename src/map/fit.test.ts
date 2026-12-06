import { clampCamera, declutterLabels, fitRect, markerScale, zoomLimits, type LabelBox } from './fit';

const view = { w: 390, h: 700 };
const none = { top: 0, right: 0, bottom: 0, left: 0 };

describe('fitRect', () => {
  it('fills the width of a portrait phone with a landscape picture, centred', () => {
    const f = fitRect({ x: 0, y: 0, w: 390, h: 200 }, view, none, 0);
    expect(f.scale).toBeCloseTo(1, 5);
    // centred vertically: picture is 200 tall in 700
    expect(f.ty).toBeCloseTo(250, 5);
    expect(f.tx).toBeCloseTo(0, 5);
  });

  it('fits a tall picture by height', () => {
    const f = fitRect({ x: 0, y: 0, w: 390, h: 1800 }, view, none, 0);
    expect(f.scale).toBeCloseTo(700 / 1800, 5);
    expect(f.tx).toBeCloseTo((390 - 390 * f.scale) / 2, 5);
  });

  it('keeps the padding and insets free of the picture', () => {
    const f = fitRect({ x: 0, y: 0, w: 100, h: 100 }, view, { top: 100, right: 0, bottom: 60, left: 0 }, 10);
    // available 370 x 520 after padding; limited by width
    expect(f.scale).toBeCloseTo(3.7, 5);
    // vertical centre of the free band (100..640) is 370
    expect(f.ty + 50 * f.scale).toBeCloseTo(370, 5);
  });

  it('never returns NaN for an empty rectangle or an empty view', () => {
    const a = fitRect({ x: 5, y: 5, w: 0, h: 0 }, view, none, 0);
    expect(Number.isFinite(a.scale) && Number.isFinite(a.tx) && Number.isFinite(a.ty)).toBe(true);
    const b = fitRect({ x: 0, y: 0, w: 10, h: 10 }, { w: 0, h: 0 }, none, 8);
    expect(Number.isFinite(b.scale)).toBe(true);
    expect(b.scale).toBeGreaterThan(0);
  });
});

describe('zoomLimits', () => {
  it('lets a very tall picture shrink to fit and allows deep zoom', () => {
    const fit = 700 / 1800;
    const { min, max } = zoomLimits(fit);
    expect(min).toBeLessThanOrEqual(fit);
    expect(max).toBeGreaterThanOrEqual(14);
    expect(max).toBeGreaterThan(fit * 8);
  });
});

describe('markerScale', () => {
  it('shrinks markers on the whole-map view, full size when zoomed, never above 1', () => {
    expect(markerScale(1, 1, 0.6)).toBeCloseTo(0.6, 5);
    expect(markerScale(8, 1, 0.6)).toBe(1);
    expect(markerScale(50, 1, 0.6)).toBe(1);
    const mid = markerScale(2, 1, 0.6);
    expect(mid).toBeGreaterThan(0.6);
    expect(mid).toBeLessThan(1);
  });
  it('is safe with zero fit scale', () => {
    expect(markerScale(1, 0, 0.6)).toBe(1);
  });
});

describe('declutterLabels', () => {
  const box = (id: string, x: number, y: number, priority: number, w = 60, h = 20): LabelBox => ({ id, x, y, w, h, priority });

  it('keeps everything that does not overlap', () => {
    expect(declutterLabels([box('a', 0, 0, 1), box('b', 100, 0, 1)])).toEqual(new Set(['a', 'b']));
  });

  it('drops the lower priority label of an overlapping pair', () => {
    const shown = declutterLabels([box('piece', 10, 5, 1), box('cache', 0, 0, 5)]);
    expect(shown.has('cache')).toBe(true);
    expect(shown.has('piece')).toBe(false);
  });

  it('is stable: ties go to the earlier label', () => {
    const shown = declutterLabels([box('a', 0, 0, 1), box('b', 5, 5, 1)]);
    expect([...shown]).toEqual(['a']);
  });

  it('lets labels touch edge to edge', () => {
    expect(declutterLabels([box('a', 0, 0, 1), box('b', 60, 0, 1)]).size).toBe(2);
  });
});

describe('clampCamera', () => {
  const content = { w: 390, h: 200 };
  it('centres a picture that is smaller than the view', () => {
    const c = clampCamera({ scale: 1, tx: -50, ty: 900 }, content, view);
    expect(c.tx).toBeCloseTo(0, 5);
    expect(c.ty).toBeCloseTo(250, 5);
  });
  it('keeps a bigger picture covering the view', () => {
    const c = clampCamera({ scale: 4, tx: 100, ty: -9999 }, content, view);
    expect(c.tx).toBe(0);
    expect(c.ty).toBeCloseTo(700 - 800, 5);
    const d = clampCamera({ scale: 4, tx: -9999, ty: 50 }, content, view);
    expect(d.tx).toBeCloseTo(390 - 1560, 5);
    expect(d.ty).toBe(0);
  });
  it('leaves a good camera alone', () => {
    const c = clampCamera({ scale: 4, tx: -300, ty: -50 }, content, view);
    expect(c).toEqual({ scale: 4, tx: -300, ty: -50 });
  });
});

describe('clampCamera with insets', () => {
  const content = { w: 390, h: 200 };
  const insets = { top: 150, right: 0, bottom: 0, left: 0 };
  it('centres a small picture in the part the screen leaves free', () => {
    // free band is 150..700 (550 tall), the picture is 200 tall: top at 150 + 175
    const c = clampCamera({ scale: 1, tx: 0, ty: 0 }, content, view, insets);
    expect(c.ty).toBeCloseTo(325, 5);
  });
  it('still keeps a big picture covering the whole view', () => {
    const c = clampCamera({ scale: 4, tx: 0, ty: 500 }, content, view, insets);
    expect(c.ty).toBe(0);
  });
});
