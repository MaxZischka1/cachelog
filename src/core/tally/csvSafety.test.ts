import { csvField } from './csv';

test('keep formula-like crew text literal in spreadsheets', () => {
  for (const name of ['=1+2', '+1+2', '@Name', '-Text', '  =1', '\t=1', '＝1']) {
    expect(csvField(name)).toBe("'" + name);
  }
  expect(csvField('=A1,B2')).toBe('"\'=A1,B2"');
  expect(csvField('McGill, Alex')).toBe('"McGill, Alex"');
  expect(csvField(-17)).toBe('-17');
  expect(csvField('-17.00')).toBe('-17.00');
});
