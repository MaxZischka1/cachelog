export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'back' | 'clear';

/** Most digits a tree count can have (999,999,999). */
const MAX_DIGITS = 9;

/** The text after one press of the in-app number pad: no leading zeros, at most nine digits. */
export function padPress(text: string, key: PadKey): string {
  if (key === 'clear') return '';
  if (key === 'back') return text.slice(0, -1);
  if (text === '' && key === '0') return '';
  if (text.length >= MAX_DIGITS) return text;
  return text + key;
}
