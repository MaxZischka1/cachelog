import { fromByteArray, toByteArray } from 'base64-js';

export function parseRadioPublicKey(value: string): Uint8Array | null {
  const input = value.replace(/\s/g, '');
  const hex = input.replace(/^0x/i, '');
  if (/^[0-9a-f]{64}$/i.test(hex)) {
    return Uint8Array.from(hex.match(/.{2}/g)!, byte => Number.parseInt(byte, 16));
  }

  if (!/^[A-Za-z0-9+/]{43}=?$/.test(input)) return null;
  const padded = input.endsWith('=') ? input : input + '=';
  const bytes = toByteArray(padded);
  return bytes.length === 32 && fromByteArray(bytes) === padded ? bytes : null;
}

/** Parse the node ID shown by the radio owner. */
export function parseRadioNodeId(value: string): number | null {
  const hex = value.trim().replace(/^!/, '').replace(/^0x/i, '');
  if (!/^[0-9a-f]{1,8}$/i.test(hex)) return null;
  const node = Number.parseInt(hex, 16);
  return node > 0 && node < 0xffffffff ? node : null;
}
