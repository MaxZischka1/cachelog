import { padPress } from './numberPad';

describe('padPress', () => {
  it('builds a count digit by digit', () => {
    expect(['2', '4', '5'].reduce((t, k) => padPress(t, k as '2'), '')).toBe('245');
  });
  it('ignores a leading zero but keeps zeros after a digit', () => {
    expect(padPress('', '0')).toBe('');
    expect(padPress('2', '0')).toBe('20');
  });
  it('removes the last digit, or clears all', () => {
    expect(padPress('245', 'back')).toBe('24');
    expect(padPress('', 'back')).toBe('');
    expect(padPress('245', 'clear')).toBe('');
  });
  it('stops at nine digits', () => {
    expect(padPress('999999999', '1')).toBe('999999999');
  });
});
