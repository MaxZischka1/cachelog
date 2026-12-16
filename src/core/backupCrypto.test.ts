import { decryptBackup, encryptBackup, isEncryptedBackup } from './backupCrypto';

// Mirror the Expo sealed-data wire format with Node's AES-GCM implementation.
jest.mock('expo-crypto', () => {
  const { randomBytes, createCipheriv, createDecipheriv } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    getRandomBytesAsync: randomBytes,
    AESEncryptionKey: { import: (bytes: Uint8Array) => Buffer.from(bytes) },
    AESSealedData: { fromCombined: (data: Uint8Array) => data },
    aesEncryptAsync(data: Uint8Array, key: Buffer) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const combined = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
      return { combined: () => combined };
    },
    aesDecryptAsync(data: Uint8Array, key: Buffer) {
      const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
      cipher.setAuthTag(data.subarray(-16));
      return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]);
    },
  };
});
// Avoid running the expensive JS loop in Jest's VM. Use the same scrypt parameters.
jest.mock('@noble/hashes/scrypt', () => ({
  scryptAsync: (password: string, salt: Uint8Array, opts: {N: number; r: number; p: number; dkLen: number}) =>
    jest.requireActual<typeof import('node:crypto')>('node:crypto').scryptSync(password, salt, opts.dkLen, { ...opts, maxmem: 64 * 1024 * 1024 }),
}));

const password = 'a long private phrase';
const data = JSON.stringify({ name: 'Cèdre 🌲', trees: 247 });
it('round trips Unicode, randomizes exports and rejects wrong passphrases and tampering', async () => {
  const text = await encryptBackup(data, password);
  expect(isEncryptedBackup(text)).toBe(true);
  expect(isEncryptedBackup(data)).toBe(false);
  expect(text).not.toContain('Cèdre');
  expect(await encryptBackup(data, password)).not.toEqual(text);
  expect(await decryptBackup(text, password)).toBe(data);
  await expect(decryptBackup(text, 'the wrong phrase')).rejects.toThrow('Passphrase');
  const i = text.length - 10;
  const changed = text.slice(0, i) + (text[i] === 'A' ? 'B' : 'A') + text.slice(i + 1);
  await expect(decryptBackup(changed, password)).rejects.toThrow('damaged');
}, 15000);

it('refuses short passwords, malformed envelopes and unknown versions', async () => {
  await expect(encryptBackup(data, 'short')).rejects.toThrow('12');
  await expect(decryptBackup('CACHELOG-ENCRYPTED:2:unknown', password)).rejects.toThrow('unsupported');
  await expect(decryptBackup('CACHELOG-ENCRYPTED:1:bad', password)).rejects.toThrow('damaged');
});
