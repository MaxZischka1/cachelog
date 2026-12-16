import { scryptAsync } from '@noble/hashes/scrypt';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { fromByteArray, toByteArray } from 'base64-js';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, getRandomBytesAsync } from 'expo-crypto';

export const MIN_PASSPHRASE = 12;
const marker = 'CACHELOG-ENCRYPTED:';
const prefix = marker + '1:';
const maxBytes = 32 * 1024 * 1024;
const invalid = 'This protected backup is damaged or uses an unsupported version.';

export function isEncryptedBackup(text: string) {
  return text.startsWith(marker);
}

// Version 1 fixes all KDF parameters so files cannot choose the cost of an import.
// The file stores a 16-byte salt and AES-256-GCM (12-byte IV, ciphertext, 16-byte tag).
async function derive(passphrase: string, salt: Uint8Array) {
  const bytes = await scryptAsync(passphrase.normalize('NFC'), salt, { N: 32768, r: 8, p: 3, dkLen: 32 });
  try {
    return await AESEncryptionKey.import(bytes);
  } finally {
    bytes.fill(0);
  }
}

export async function encryptBackup(plain: string, passphrase: string) {
  if (passphrase.trim().length < MIN_PASSPHRASE) throw new Error('Use at least 12 characters for your passphrase.');
  const large = 'Protected backups support up to 32 MiB. Reduce map images before trying again.';
  if (plain.length > maxBytes) throw new Error(large);
  const data = utf8ToBytes(plain);
  if (data.length > maxBytes) throw new Error(large);
  const salt = await getRandomBytesAsync(16);
  const key = await derive(passphrase, salt);
  const sealed = await aesEncryptAsync(data, key);
  return prefix + bytesToHex(salt) + ':' + fromByteArray(await sealed.combined());
}

export async function decryptBackup(text: string, passphrase: string) {
  if (!text.startsWith(prefix) || text.length > prefix.length + 33 + 4 * Math.ceil((maxBytes + 28) / 3)) {
    throw new Error(invalid);
  }
  const salt = text.slice(prefix.length, prefix.length + 32);
  const encoded = text.slice(prefix.length + 33);
  if (!/^[0-9a-f]{32}$/.test(salt) || text[prefix.length + 32] !== ':' ||
      encoded.length < 40 || encoded.length % 4 !== 0) throw new Error(invalid);
  const bytes = toByteArray(encoded);
  if (bytes.length > maxBytes + 28 || fromByteArray(bytes) !== encoded) throw new Error(invalid);
  const key = await derive(passphrase, hexToBytes(salt));
  try {
    const plain = await aesDecryptAsync(AESSealedData.fromCombined(bytes), key);
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('Passphrase incorrect or backup damaged. Check the passphrase and try again.');
  }
}
