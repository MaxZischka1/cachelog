import { utf8ToBytes } from '@noble/hashes/utils';
import { effectivePlan } from './effectivePlan';
import { backupToCloud } from './cloudBackup';
import { syncCounts } from './countSync';
import { makePlanFile, parsePlanFile, today } from './plan';
import { includesPlanter } from './planterAccess';
import type { Store } from './store';
import type { Block, PlanFile } from './types';

type Rpc = <T>(name: string, args: Record<string, unknown>) => Promise<T>;
type Ref = { blockId: string; version: number };
type Envelope = Ref & { day: string; publishedAt: string };
export type Media = {
  attach: (file: PlanFile) => Promise<{ file: PlanFile; missing: string[] }>;
  extract: (file: PlanFile, local: Block | null) => Promise<{ block: Block; dropped: string[] }>;
};
export type Progress = { pending: Ref[]; delivered: Record<string, number> };
export type Result = Progress & { received: number; sent: number; downloaded: number; errors: string[] };
const prefix = (id: string) => 'block:' + id + ':';
const uploaded = (id: string) => prefix(id) + 'uploaded';
export const receivedSnapshotKey = (id: string, v: number) => prefix(id) + 'received:' + v;
const MAX_BYTES = 12 * 1024 * 1024;

export async function readProgress(store: Store): Promise<Progress> {
  const delivered: Record<string, number> = Object.create(null);
  for (const { id } of await store.listBlocks()) {
    const version = Number(await store.syncGet(uploaded(id)));
    if (version) delivered[id] = version;
  }
  return { pending: await store.pendingPlans(), delivered };
}

async function publish(store: Store, rpc: Rpc, media: Media, ref: Ref) {
  const { blockId, version } = ref;
  const saved = await store.syncGet(prefix(blockId) + 'publish:' + version);
  const block: Block | null = saved ? JSON.parse(saved) : await store.getBlock(blockId);
  const plan = await store.getVersion(blockId, version);
  if (!block || !plan) throw new Error('Publication unavailable on this phone.');
  const { file, missing } = await media.attach(makePlanFile(block, plan));
  if (missing.length) throw new Error('Map missing. Restore the map or share a file manually.');
  // Do not disclose app container paths. The receiver generates its own file names.
  for (const layer of file.block.layers) {
    if (layer.kind === 'raster') layer.imageUri = /\.jpe?g$/i.test(layer.imageUri) ? 'map.jpg' : 'map.png';
  }
  file.exportedAt = plan.publishedAt;
  if (utf8ToBytes(JSON.stringify(file)).length > MAX_BYTES) {
    throw new Error('Plan exceeds 12 MB. Use file sharing or reduce the map size.');
  }
  const result = await rpc<{ok: boolean}>('publish_plan', { p_file: file });
  if (result?.ok !== true) throw new Error('Upload not confirmed. Retrying automatically.');
  const highest = Number(await store.syncGet(uploaded(blockId))) || 0;
  await store.syncSet(uploaded(blockId), String(Math.max(highest, version)));
  await store.finishPlan(blockId, version);
}

async function download(store: Store, rpc: Rpc, media: Media, item: Envelope) {
  const { blockId, version, day, publishedAt } = item;
  const stored = await store.getVersion(blockId, version);
  const receipt = prefix(blockId) + 'download:' + version;
  if (stored?.publishedAt === publishedAt && await store.syncGet(receipt)) return false;
  const payload = await rpc<PlanFile>('fetch_plan', { p_block: blockId, p_version: version });
  const file = parsePlanFile(JSON.stringify(payload));
  if (file.block.id !== blockId || file.version.version !== version || file.version.content.day !== day ||
      file.version.publishedAt !== publishedAt || !includesPlanter(file.version, await store.getSettings())) {
    throw new Error('Unexpected plan or recipient. Refresh your crew assignment.');
  }
  const prior = await store.getBlock(blockId);
  const { block, dropped } = await media.extract(file, prior);
  if (dropped.length) throw new Error('Incomplete map. Ask your crew boss to send the full plan.');
  await saveReceivedPlan(store, block, file.version);
  await store.syncSet(prefix(blockId) + 'enabled', 'yes');
  await store.syncSet(receipt, publishedAt);
  return true;
}

// Keep the map and prices paired with their shift, including plans received as files.
export async function saveReceivedPlan(store: Store, block: Block, plan: PlanFile['version']) {
  const current = await store.getLatestVersion(block.id);
  if (current && current.version !== plan.version) {
    const key = receivedSnapshotKey(block.id, current.version);
    if (!await store.syncGet(key)) {
      const prior = await store.getBlock(block.id);
      if (prior) await store.syncSet(key, JSON.stringify(prior));
    }
  }
  await store.receivePlan(block, plan);
  await store.syncSet(receivedSnapshotKey(block.id, plan.version), JSON.stringify(block));
}

export async function blockForVersion(store: Store, id: string, version: number) {
  const raw = await store.syncGet(receivedSnapshotKey(id, version));
  return raw ? JSON.parse(raw) as Block : store.getBlock(id);
}

// A successful inbox is authoritative. An outage must never withdraw a saved plan.
// Keep prior versions in the archive, but block logging against a withdrawn shift.
async function updateAvailability(store: Store, plans: Envelope[]) {
  let changed = false;
  for (const { id } of await store.listBlocks()) {
    const key = prefix(id) + 'availability';
    const raw = await store.syncGet(key);
    const days: Record<string, number> = JSON.parse(raw ?? '{}');
    for (const date of Object.keys(days)) days[date] = -Math.abs(days[date]);
    for (const item of plans) if (item.blockId === id) days[item.day] = item.version;
    const next = JSON.stringify(days);
    if (next !== (raw ?? '{}')) {
      await store.syncSet(key, next);
      changed = true;
    }
  }
  return changed;
}

export async function fieldPlan(store: Store, id: string, day = today()) {
  const candidate = effectivePlan(await store.listVersions(id), day);
  if (!candidate) return;
  const days = JSON.parse(await store.syncGet(prefix(id) + 'availability') ?? '{}');
  const listed = days[candidate.content.day] ?? 0;
  if ((listed < 0 && candidate.version <= -listed) || listed > candidate.version) return;
  return candidate;
}

/** Keep today's chosen block. Do not automatically navigate away from a current shift. */
export async function selectCurrentBlock(store: Store, day: string) {
  const settings = await store.getSettings();
  if (!settings || settings.role !== 'planter') return false;
  let best: { id: string; at: string } | undefined;
  let next: { id: string; day: string } | undefined;
  for (const { id } of await store.listBlocks()) {
    const plan = await fieldPlan(store, id, day);
    if (!settings.activeBlockId && !plan) {
      for (const v of await store.listVersions(id)) {
        const date = v.content.day;
        if (date > day && includesPlanter(v, settings) && (!next || date < next.day)) next = { id, day: date };
      }
    }
    if (plan?.content.day !== day || !includesPlanter(plan, settings)) continue;
    if (settings.activeBlockId === id) return false;
    if (!best || plan.publishedAt > best.at) best = { id, at: plan.publishedAt };
  }
  const activeBlockId = best?.id ?? next?.id;
  if (!activeBlockId) return false;
  const current = await store.getSettings();
  if (!current || current.activeBlockId !== settings.activeBlockId) return false;
  await store.saveSettings({ ...current, activeBlockId });
  return true;
}

/** One serialized pass per workspace. Failed items remain durable and never roll back a local save. */
export async function syncField(store: Store, rpc: Rpc, media: Media, changed: () => void, day = today()): Promise<Result> {
  const settings = await store.getSettings();
  if (!settings?.accountId || !settings.workspaceId) throw new Error('Sign in to sync your crew.');
  const boss = settings.role === 'crew-boss';
  const errors: string[] = [];
  const report = (e: unknown) => {
    const message = e instanceof Error ? e.message : 'Sync interrupted.';
    if (!errors.includes(message)) errors.push(message);
  };
  let downloaded = 0, sent = 0, received = 0;
  if (boss) {
    const pending = await store.pendingPlans();
    for (const item of pending) {
      try {
        await publish(store, rpc, media, item);
      } catch (e) { report(e); }
    }
  } else {
    try {
      const { plans } = await rpc<{plans: Envelope[]}>('plan_inbox', {});
      if (!Array.isArray(plans) || plans.some(p => !p?.blockId || !Number.isSafeInteger(p.version) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(p.day) || !p.publishedAt)) throw new Error('Cannot read the plan list.');
      for (const item of plans.sort((a, b) => Number(b.day === day) - Number(a.day === day) || b.day.localeCompare(a.day))) {
        try {
          if (await download(store, rpc, media, item)) {
            downloaded++;
            changed();
          }
        } catch (e) { report(e); }
      }
      if (await updateAvailability(store, plans)) changed();
    } catch (e) { report(e); }
    if (await selectCurrentBlock(store, day)) changed();
  }
  const progress = await readProgress(store);
  for (const block of await store.listBlocks()) {
    // A boss phone restored from a backup has the published versions but no upload marker yet.
    // Pulling is harmless for a block the server does not know: the page is empty.
    if (boss ? !progress.delivered[block.id] && !(await store.listVersions(block.id)).length
      : !await store.syncGet(prefix(block.id) + 'enabled')) continue;
    try {
      const counts = await syncCounts(store, rpc, block.id);
      sent += counts.sent;
      received += counts.received;
      if (counts.received) changed();
    } catch (e) { report(e); }
  }
  if (boss) {
    try {
      await backupToCloud(store, rpc);
    } catch (e) { report(e); }
  }
  return { ...progress, received, sent, downloaded, errors };
}
