import { fromByteArray } from 'base64-js';
import { parseRadioPublicKey } from './pairing';

test('accepts a pasted hex key or a standard base64 key', () => {
  const bytes = Uint8Array.from({ length: 32 }, (_, i) => 240 - i);
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const base64 = fromByteArray(bytes);
  expect(parseRadioPublicKey('0x' + hex)).toEqual(bytes);
  expect(parseRadioPublicKey('  ' + base64 + '\n')).toEqual(bytes);
  expect(parseRadioPublicKey(base64.slice(0, -1))).toEqual(bytes);
});

test('rejects the wrong length and noncanonical base64', () => {
  expect(parseRadioPublicKey('a'.repeat(62))).toBeNull();
  expect(parseRadioPublicKey('A'.repeat(42) + 'B=')).toBeNull();
  expect(parseRadioPublicKey('A'.repeat(43) + '==')).toBeNull();
});
