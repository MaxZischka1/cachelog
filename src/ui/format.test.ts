import { fmtDateTime, fmtDay, fmtInt, fmtTime, phoneIn, spacingFor } from './format';

// The formatters are built once; they must say exactly what the per-call versions said.
describe('cached formatters', () => {
  it('match toLocale* output', () => {
    const iso = '2026-12-06T18:05:00.000Z';
    expect(fmtTime(iso)).toBe(new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }));
    expect(fmtDateTime(iso)).toBe(new Date(iso).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
    expect(fmtDay('2026-12-06')).toBe(new Date(2026, 11, 6).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' }));
    expect(fmtInt(1234567.4)).toBe('1,234,567');
  });

  it('passes through what it cannot read', () => {
    expect(fmtTime('not a time')).toBe('not a time');
    expect(fmtDay('soon')).toBe('soon');
  });
});

describe('spacingFor', () => {
  it('gives the square spacing for a density', () => {
    expect(spacingFor(1600)).toBe('2.5');
    expect(spacingFor(1000)).toBe('3.2');
  });
});

describe('phoneIn', () => {
  it('finds a phone number in a hospital line', () => {
    expect(phoneIn('Prince George Hospital, (250) 565-2000')).toBe('2505652000');
    expect(phoneIn('UHNBC +1 250 565 2000, 1475 Edmonton St')).toBe('+12505652000');
  });
  it('ignores text with no number, or a short one', () => {
    expect(phoneIn('Prince George Hospital')).toBeUndefined();
    expect(phoneIn('Highway 16, km 42')).toBeUndefined();
    expect(phoneIn(undefined)).toBeUndefined();
  });
});
