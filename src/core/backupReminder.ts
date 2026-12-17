import { readCloudBackupState } from './cloudBackup';
import { isOwnEntry } from './backup';
import type { Store } from './store';

export const FILE_BACKUP_KEY = 'backup:file-confirmed';
export const REMINDER_KEY = 'backup:deferred';
const day = 24 * 60 * 60 * 1000;

export async function backupDue(store: Store, now = Date.now()) {
  const settings = await store.getSettings();
  if (!settings) return false;
  const boss = settings.role === 'crew-boss';
  const valid = (time: number) => time > 0 && time <= now ? time : 0;
  const deferred = valid(Number(await store.syncGet(REMINDER_KEY)));
  if (deferred && now - deferred < day) return false;
  const file = valid(Number(await store.syncGet(FILE_BACKUP_KEY)));
  const online = boss ? await readCloudBackupState(store) : {};
  // A successful unchanged check also confirms the existing online copy.
  const checked = online.hash && online.savedAt ? valid(Number(online.checkedAt)) : 0;
  const covered = Math.max(file, checked);
  if (covered && now - covered < day) return false;
  for (const block of await store.listBlocks()) {
    if (boss) {
      if (Date.parse(block.createdAt) > covered) return true;
      const draft = await store.getDraft(block.id);
      if (draft && Date.parse(draft.updatedAt) > covered) return true;
      const plan = await store.getLatestVersion(block.id);
      if (plan && Date.parse(plan.publishedAt) > covered) return true;
    }
    const log = await store.listLog(block.id);
    if (log.some(entry => entry.type !== 'plan-read' && Date.parse(entry.createdAt) > covered &&
        (boss || isOwnEntry(entry, settings)))) return true;
  }
  return false;
}
