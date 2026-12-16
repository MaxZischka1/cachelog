import { parseTreeCount } from './treeCount';

it.each(['', ' ', '0', '00', '-1', '+2', '1.5', '1,5', '1e3', '22x', '1000000000', '9007199254740992'])('rejects invalid tree count %p', (text) => {
  expect(parseTreeCount(text)).toBeUndefined();
});

it('accepts positive whole tree counts', () => {
  expect(parseTreeCount(' 0245 ')).toBe(245);
  expect(parseTreeCount('1')).toBe(1);
});
