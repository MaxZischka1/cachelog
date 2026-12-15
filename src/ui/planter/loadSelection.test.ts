import { speciesForCache } from './loadSelection';

const mixed = { trees: [{ species: 'Sx', count: 200 }, { species: 'Pl', count: 400 }] };
const available = ['Fd', 'Sx', 'Pl'];

describe('load selection', () => {
  it('keeps the last species when the new cache stocks it', () => {
    expect(speciesForCache(mixed, available, 'Pl')).toBe('Pl');
  });
  it('does not carry an unrelated species into a new cache', () => {
    expect(speciesForCache(mixed, available, 'Fd')).toBe('Sx');
  });
  it('allows unstocked caches to use species from the block', () => {
    expect(speciesForCache({ trees: [] }, available, 'Pl')).toBe('Pl');
    expect(speciesForCache(undefined, available, 'old')).toBe('Fd');
  });
  it('does not invent a species when the plan has none', () => {
    expect(speciesForCache({ trees: [] }, [])).toBeUndefined();
  });
});
