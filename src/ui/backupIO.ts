import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { BACKUP_FILE_EXTENSION, backupProblems, checkBackupOwner, makeBackup, serializeBackup, type BackupFile, type BackupMaps } from '../core/backup';
import { encryptBackup } from '../core/backupCrypto';
import { today } from '../core/plan';
import type { Store } from '../core/store';
import type { PlanFile, RasterLayer } from '../core/types';
import { confirm } from './alerts';
import { shareTextFile } from './files';
import { extractImages, restoreMissingMaps } from './planFileImages';
import { flushLogWrites } from './optimisticLog';
import { paint, stepStatus, type ReportProgress } from './taskProgress';

/** Map pictures above this many MB in total are left out of the backup, and the person is told. */
export const MAX_BACKUP_MAP_MB = 100;

/** Writes restored map pictures into this phone's maps folder, like opening a plan file does. */
export const phoneMaps: BackupMaps = {
  unpack: (block, images, previous) => extractImages({ block, images } as unknown as PlanFile, previous),
  repair: async (local, backed, images) => {
    const here = new Set(local.layers.map((l) => l.id));
    // Only pictures for layers this phone already has; a layer deleted here stays deleted.
    const layers = backed.layers.filter((l) => here.has(l.id));
    return restoreMissingMaps({ block: { ...backed, layers }, images } as unknown as PlanFile, local);
  },
};

const rasters = (file: BackupFile) => file.blocks.flatMap(b =>
  [b, ...(b.snapshots ?? [])].flatMap(item => (item.block?.layers ?? [])
    .filter((l): l is RasterLayer => l.kind === 'raster' && (item === b ||
      !b.block?.layers.some(current => current.kind === 'raster' && current.id === l.id && current.imageUri === l.imageUri)))
    .map(layer => ({ item, layer }))));

function mapBytes(file: BackupFile): number {
  let total = 0;
  for (const { layer } of rasters(file)) {
    try {
      total += new File(layer.imageUri).size;
    } catch {
      // A picture that can't be found has no size.
    }
  }
  return total;
}

/** Adds each map picture to its block. Returns the names of layers whose picture could not be read. */
async function attachMapPictures(file: BackupFile, onPicture?: (n: number, of: number) => void): Promise<string[]> {
  const missing: string[] = [];
  const all = rasters(file);
  let n = 0;
  for (const { item, layer } of all) {
    onPicture?.(++n, all.length);
    try {
      const f = new File(layer.imageUri);
      if (!f.exists) throw new Error('missing');
      (item.images ??= {})[layer.id] = await f.base64();
    } catch {
      missing.push(layer.name);
    }
  }
  return missing;
}

/** Build the backup and open the share sheet. Resolves false if the person backed out. */
export async function shareBackup(store: Store, passphrase: string | null, report?: ReportProgress): Promise<boolean> {
  report?.({ label: 'Collecting workspace records…' });
  await paint();
  await flushLogWrites();
  const file = await makeBackup(store);
  if (file.blocks.length === 0) throw new Error('There is nothing to back up yet. Create or import a block first.');
  // Refuse to export a file this workspace could never restore.
  checkBackupOwner(file, await store.getSettings());
  const pictures = rasters(file).length;
  let withMaps = pictures > 0;
  if (pictures > 0 && Platform.OS !== 'web') {
    const mb = mapBytes(file) / (1024 * 1024);
    // Leave room for the base64 expansion of images inside the encrypted payload.
    if (mb > (passphrase === null ? MAX_BACKUP_MAP_MB : 20)) {
      report?.(null);
      const go = await confirm(
        'Map pictures are too big to include',
        `The map pictures on this phone add up to about ${Math.round(mb)} MB. Save blocks, plans and logs without pictures? Keep the original plan files to restore maps later.`,
        'Back up without maps',
      );
      if (!go) return false;
      withMaps = false;
    }
  }
  if (withMaps) {
    const missing = await attachMapPictures(file, (n, of) => {
      report?.(stepStatus(`Adding map picture ${n} of ${of}…`, n, of));
    });
    await paint();
    if (missing.length) {
      report?.(null);
      const go = await confirm('Some maps cannot be included', `These map pictures are missing from this phone and will not be in the backup: ${missing.join(', ')}.`, 'Back up anyway');
      if (!go) return false;
    }
  }
  report?.({ label: 'Making the backup file…' });
  await paint();
  const problems = backupProblems(file);
  if (problems.length) {
    report?.(null);
    const go = await confirm('Some records cannot be restored', `The following would be left out during restore.\n${problems.join('\n')}`, 'Back up anyway');
    if (!go) return false;
  }
  if (passphrase !== null) {
    report?.({ label: 'Encrypting your backup…' });
    await paint();
  }
  const content = passphrase === null ? serializeBackup(file) : await encryptBackup(serializeBackup(file), passphrase);
  report?.(null);
  const name = `Blockline-${passphrase === null ? 'unprotected' : 'encrypted'}-${today()}${BACKUP_FILE_EXTENSION}`;
  await shareTextFile(name, content, { mimeType: passphrase === null ? 'application/json' : 'application/octet-stream', UTI: 'com.cachelog.file', dialogTitle: 'Back up this phone' });
  return true;
}
