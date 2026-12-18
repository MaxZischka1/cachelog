import { isKnownMissing, tileUri } from './tileCache';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  Directory: class { exists = true; },
  File: class {
    static async downloadFileAsync(_url: string, part: { exists: boolean }) {
      part.exists = true;
      throw new Error('offline');
    }
    exists = false;
    delete() { this.exists = false; }
  },
}));

it('allows immediate manual retries after a failed display request and expires failures', async () => {
  const source = { id: 'test', url: 'https://example.invalid', minZoom: 1, maxZoom: 16, attribution: '' };
  const tile = { x: 1, y: 1, z: 2 };
  const file = jest.requireMock('expo-file-system').File;
  const download = jest.spyOn(file, 'downloadFileAsync');
  jest.useFakeTimers();
  try {
    await tileUri(source, tile);
    expect(isKnownMissing(source, tile)).toBe(true);
    await tileUri(source, tile);
    expect(download).toHaveBeenCalledTimes(1);
    await tileUri(source, tile, { retry: true });
    expect(download).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(30000);
    expect(isKnownMissing(source, tile)).toBe(false);
  } finally {
    download.mockRestore();
    jest.useRealTimers();
  }
});
