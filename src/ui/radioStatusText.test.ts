import { radioStatusText } from './radioStatusText';

const base = { boss: false, connected: false, reconnecting: false, paired: false, pending: 0, fileOnly: 0 };

describe('radioStatusText', () => {
  test('no radio set up: never claims a receipt is coming', () => {
    expect(radioStatusText(base)).toBe('No radio set up');
    expect(radioStatusText({ ...base, pending: 2 })).toBe('No radio · 2 entries saved on this phone');
    expect(radioStatusText({ ...base, pending: 0, fileOnly: 1 })).toBe('No radio · 1 entry saved on this phone');
    expect(radioStatusText({ ...base, boss: true })).toBe('No radio set up');
  });

  test('paired but out of reach says what is waiting', () => {
    expect(radioStatusText({ ...base, paired: true })).toBe('Radio offline · Tap to connect');
    expect(radioStatusText({ ...base, paired: true, pending: 2 })).toBe('Radio offline · 2 without radio receipt · Tap to connect');
  });

  test('connected and reconnecting', () => {
    expect(radioStatusText({ ...base, paired: true, connected: true })).toBe('Radio connected');
    expect(radioStatusText({ ...base, paired: true, connected: true, pending: 3, fileOnly: 1 })).toBe('Radio connected · 3 without radio receipt · 1 by file only');
    expect(radioStatusText({ ...base, paired: true, reconnecting: true })).toBe('Reconnecting radio');
  });
});
