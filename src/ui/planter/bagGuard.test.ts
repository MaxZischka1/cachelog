import { createBagGuard } from './bagGuard';

describe('bag-up guard', () => {
  test('a second tap on the same bag-up within the window is held back', () => {
    const g = createBagGuard(2500);
    expect(g.begin('c1:Sx:200', 1000)).toBe('ok');
    g.end(true, 1100);
    expect(g.begin('c1:Sx:200', 1400)).toBe('repeat');
    expect(g.begin('c1:Sx:200', 3700)).toBe('ok');
  });

  test('nothing else starts while a write is in flight', () => {
    const g = createBagGuard(2500);
    expect(g.begin('c1:Sx:200', 0)).toBe('ok');
    expect(g.begin('c1:Sx:300', 10)).toBe('busy');
  });

  test('a different bag-up is allowed straight after', () => {
    const g = createBagGuard(2500);
    g.begin('c1:Sx:200', 0);
    g.end(true, 50);
    expect(g.begin('c1:Pl:200', 100)).toBe('ok');
  });

  test('a failed write or an undo does not block the retry', () => {
    const g = createBagGuard(2500);
    g.begin('c1:Sx:200', 0);
    g.end(false, 50);
    expect(g.begin('c1:Sx:200', 100)).toBe('ok');
    g.end(true, 150);
    g.reset();
    expect(g.begin('c1:Sx:200', 200)).toBe('ok');
  });

  test('a deliberate tap after the refusal goes through, a bounce does not', () => {
    const g = createBagGuard(2500);
    g.begin('c1:Sx:200', 0);
    g.end(true, 50);
    expect(g.begin('c1:Sx:200', 300)).toBe('repeat');
    expect(g.begin('c1:Sx:200', 500)).toBe('repeat');
    expect(g.begin('c1:Sx:200', 1000)).toBe('ok');
    g.end(true, 1050);
    expect(g.begin('c1:Sx:200', 1200)).toBe('repeat');
  });

  test('a phone clock that jumps backwards never blocks a bag-up', () => {
    const g = createBagGuard(2500);
    g.begin('c1:Sx:200', 10_000_000);
    g.end(true, 10_000_100);
    expect(g.begin('c1:Sx:200', 5_000_000)).toBe('ok');
  });
});
