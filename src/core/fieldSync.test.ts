import { MemoryStore } from '../db/memoryStore';
import { blockForVersion, fieldPlan, saveReceivedPlan, syncField, type Media } from './fieldSync';
import { emptyPlan, makePlanFile } from './plan';
import type { Block, PlanFile, PlanVersion } from './types';

const day = '2026-12-15';
const next = '2026-12-16';
const block: Block = { id: 'cedar', name: 'Cedar', createdAt: day, emergency: {}, pricesCents: { Pl: 18 }, layers: [] };
function plan(n: number, date = day): PlanVersion {
  return { blockId: block.id, version: n, publishedAt: day + 'T12:00:00Z', author: 'Jo',
    parentVersion: n > 1 ? n - 1 : null, content: {
      ...emptyPlan(block.id, date), planters: [{ id: 'sam', name: 'Sam' }],
    } };
}
const media: Media = {
  attach: async file => ({ file, missing: [] }),
  extract: async file => ({ block: file.block, dropped: [] }),
};
async function phone(boss = false) {
  const db = new MemoryStore();
  await db.saveSettings({ deviceId: 'phone', accountId: boss ? 'jo' : 'sam', userName: boss ? 'Jo' : 'Sam',
    role: boss ? 'crew-boss' : 'planter', workspaceId: 'field', planterId: boss ? undefined : 'sam' });
  return db;
}
const noop = () => {};
function server(files: PlanFile[]) {
  return async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    if (name === 'plan_inbox') return { plans: files.map(({version: v}) =>
      ({ blockId: v.blockId, version: v.version, day: v.content.day, publishedAt: v.publishedAt })) } as T;
    if (name === 'fetch_plan') return files.find(f => f.version.version === args.p_version) as T;
    throw new Error('Unexpected request ' + name);
  };
}
test('offline publication retries the original snapshot after block edits and a lost reply', async () => {
  const db = await phone(true);
  await db.saveBlock(block);
  await db.addVersion(plan(1), true);
  const payloads: unknown[] = [];
  const rpc = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    if (name === 'pull_counts') return { entries: [], cursor: 0 } as T;
    if (name === 'save_phone_backup') return { ok: true } as T;
    payloads.push(args.p_file);
    if (payloads.length === 1) throw new Error('reply lost');
    return { ok: true } as T;
  };
  expect((await syncField(db, rpc, media, noop)).pending).toHaveLength(1);
  await db.saveBlock({ ...block, name: 'Changed' });
  const result = await syncField(db, rpc, media, noop);
  expect(result.pending).toHaveLength(0);
  expect(result.delivered.cedar).toBe(1);
  expect(payloads[0]).toEqual(payloads[1]);
  expect(payloads[1]).toMatchObject({ block: { name: 'Cedar' } });
});
test('tomorrow saves offline without changing today’s assignment, map metadata or price', async () => {
  const db = await phone();
  const files = [makePlanFile({ ...block, name: 'New', pricesCents: { Pl: 27 } }, plan(2, next)), makePlanFile(block, plan(1))];
  const run = () => syncField(db, server(files), media, noop, day);
  expect((await run()).downloaded).toBe(2);
  expect((await run()).downloaded).toBe(0);
  expect((await db.getSettings())?.activeBlockId).toBe(block.id);
  expect((await fieldPlan(db, block.id, day))?.version).toBe(1);
  expect(await blockForVersion(db, block.id, 1)).toEqual(block);
  expect((await fieldPlan(db, block.id, next))?.version).toBe(2);
  await syncField(db, async () => { throw new Error('offline'); }, media, noop, day);
  expect(await fieldPlan(db, block.id, day)).toBeDefined();
  files.pop();
  await run();
  expect(await fieldPlan(db, block.id, day)).toBeUndefined();
  expect(await db.getVersion(block.id, 1)).toBeDefined();
});
test('a future-only download activates at rollover, even without a network', async () => {
  const db = await phone();
  await syncField(db, server([makePlanFile(block, plan(1, next))]), media, noop, day);
  expect((await db.getSettings())?.activeBlockId).toBe(block.id);
  expect(await fieldPlan(db, block.id, day)).toBeUndefined();
  expect((await fieldPlan(db, block.id, next))?.version).toBe(1);
});
test('wrong recipient, incomplete maps and conflicting versions cannot replace local data', async () => {
  const db = await phone();
  const file = makePlanFile(block, plan(1));
  file.version.content.planters = [{ id: 'impostor', name: 'Sam' }];
  expect((await syncField(db, server([file]), media, noop, day)).errors).toHaveLength(1);
  file.version = plan(1);
  await syncField(db, server([file]), { ...media, extract: async () => ({block, dropped: ['map']}) }, noop, day);
  expect(await db.getVersion(block.id, 1)).toBeNull();
  await db.saveBlock(block);
  await db.addVersion({ ...plan(1), message: 'local' });
  expect((await syncField(db, server([file]), media, noop, day)).errors).toHaveLength(1);
  expect((await db.getVersion(block.id, 1))?.message).toBe('local');
});

test('a future file import preserves the previous offline block without enabling uploads', async () => {
  const db = await phone();
  await db.saveBlock(block);
  await db.addVersion(plan(1));
  const tomorrow = { ...block, name: 'New map', pricesCents: { Pl: 27 } };
  await saveReceivedPlan(db, tomorrow, plan(2, next));
  expect(await blockForVersion(db, block.id, 1)).toEqual(block);
  expect(await blockForVersion(db, block.id, 2)).toEqual(tomorrow);
  expect(await db.syncGet('block:cedar:enabled')).toBeNull();
});
