import { pinFixOk } from './pinFix';

const opened = 1_000_000;

describe('pinFixOk', () => {
  it('accepts a fresh, tight fix', () => {
    expect(pinFixOk({ accuracyM: 6, timestamp: opened + 2000 }, opened)).toBe(true);
    expect(pinFixOk({ accuracyM: 25, timestamp: opened - 10_000 }, opened)).toBe(true);
  });
  it('refuses a cached fix from before the sheet opened, however tight', () => {
    expect(pinFixOk({ accuracyM: 3, timestamp: opened - 180_000 }, opened)).toBe(false);
  });
  it('refuses a rough or unknown accuracy', () => {
    expect(pinFixOk({ accuracyM: 40, timestamp: opened }, opened)).toBe(false);
    expect(pinFixOk({ accuracyM: null, timestamp: opened }, opened)).toBe(false);
    expect(pinFixOk({ accuracyM: 5, timestamp: null }, opened)).toBe(false);
  });
});
