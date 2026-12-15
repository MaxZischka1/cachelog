/**
 * Basemap tile files on the phone. A tile seen once is kept on disk (expo-file-system, in the
 * cache folder) so the area still shows without signal. Never throws: a tile that cannot be had
 * resolves to null and the map simply shows nothing there. On web the remote URL is used as is.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { tileKey, tileUrl, type TileRef, type TileSource } from './tiles';

const MAX_PARALLEL = 6;
/** Tiles the server said it does not have (or that failed): not asked for again until the app restarts. */
const missing = new Set<string>();
const inflight = new Map<string, Promise<string | null>>();
const queue: (() => void)[] = [];
let running = 0;

function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    running += 1;
    queue.shift()!();
  }
}

function slot<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push(() => {
      job().then(resolve, reject).finally(() => {
        running -= 1;
        pump();
      });
    });
    pump();
  });
}

function fileFor(src: TileSource, t: TileRef): { dir: Directory; file: File } {
  const dir = new Directory(Paths.cache, 'tiles', src.id, String(t.z), String(t.x));
  return { dir, file: new File(dir, `${t.y}.tile`) };
}

export function isKnownMissing(src: TileSource, t: TileRef): boolean {
  return missing.has(tileKey(src, t));
}

/** A readable image address for the tile, or null when there is none. Downloads (and keeps) it when needed. */
export function tileUri(src: TileSource, t: TileRef): Promise<string | null> {
  if (t.z < src.minZoom || t.z > src.maxZoom) return Promise.resolve(null);
  if (Platform.OS === 'web') return Promise.resolve(tileUrl(src, t));
  const key = tileKey(src, t);
  if (missing.has(key)) return Promise.resolve(null);
  const have = inflight.get(key);
  if (have) return have;
  const job = (async (): Promise<string | null> => {
    try {
      const { dir, file } = fileFor(src, t);
      if (file.exists && file.size > 0) return file.uri;
      return await slot(async () => {
        if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
        const part = new File(dir, `${t.y}.part`);
        try {
          await File.downloadFileAsync(tileUrl(src, t), part, { idempotent: true });
          if (!part.exists || part.size === 0) throw new Error('empty');
          if (file.exists) file.delete();
          part.move(file);
          return file.uri;
        } catch {
          try {
            if (part.exists) part.delete();
          } catch {
            // nothing to clean
          }
          missing.add(key);
          return null;
        }
      });
    } catch {
      missing.add(key);
      return null;
    }
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}
