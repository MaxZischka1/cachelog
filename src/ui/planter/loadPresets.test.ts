import { loadPresets } from './loadPresets';
test('keeps the normal presets for a missing, invalid or standard load', () => {
  for (const recent of [undefined, 0, -1, 1.5, NaN, 1_000_000_000, 200]) expect(loadPresets(recent)).toEqual([100, 200, 300, 400]);
});
test('offers a recently used custom load without adding another button', () => {
  expect(loadPresets(250)).toEqual([100, 200, 250, 300]);
  expect(loadPresets(520)).toEqual([100, 200, 300, 520]);
});
