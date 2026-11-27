import { sampleVersion } from '../plan/testFixtures';
import { MemoryStore } from '../../db/memoryStore';
import { makeEntry, voidEntry } from './log';
import { makeLogFile, parseLogFile, serializeLogFile } from './logFile';
import { radioReadersFor, readersFor } from './receipts';

const plan = sampleVersion(2);
const ctx = { blockId: plan.blockId, day: plan.content.day, deviceId: 'phone', author: 'Jess' };
const fields = { planterId: 'p1', version: plan.version, publishedAt: plan.publishedAt };

test('offline confirmation travels with tallies and retries count once for this publication', async () => {
  const receipt = makeEntry('plan-read', fields, ctx);
  const bag = makeEntry('bagup', { planterId: 'p1', cacheId: 'c1', trees: [{ species: 'Sx', count: 200 }] }, ctx);
  const text = serializeLogFile(makeLogFile(plan.blockId, ctx.deviceId, ctx.author, [bag, receipt]));
  expect(JSON.parse(text).entries).toEqual([bag]); // Compatible with v1 apps that read only entries.
  const file = parseLogFile(text);
  const boss = new MemoryStore();
  await boss.appendLog(file.entries);
  await boss.appendLog(file.entries);
  const log = await boss.listLog(plan.blockId);
  expect(log).toHaveLength(2);
  expect([...readersFor(plan, log)]).toEqual(['p1']);
  expect(readersFor(sampleVersion(3), log).size).toBe(0);
  expect(readersFor({ ...plan, publishedAt: 'another-publication' }, log).size).toBe(0);
  expect(readersFor({ ...plan, blockId: 'other-block' }, log).size).toBe(0);
  expect(readersFor(plan, [...log, voidEntry(receipt, 'wrong identity', ctx)]).size).toBe(0);
});

test('damaged confirmations fail the whole import', () => {
  const receipt = makeEntry('plan-read', fields, ctx);
  const wire = JSON.parse(serializeLogFile(makeLogFile(plan.blockId, 'phone', 'Jess', [receipt])));
  for (const changes of [{ planterId: '' }, { blockId: 'other' }, { version: 1.5 }, { publishedAt: 0 }]) {
    expect(() => parseLogFile(JSON.stringify({ ...wire, receipts: [{ ...receipt, ...changes }] }))).toThrow();
  }
});

test('radio receipts survive settings storage and appear only for the matching publication', async () => {
  const store = new MemoryStore();
  const receipt = { ...fields, blockId: plan.blockId };
  await store.saveSettings({
    role: 'crew-boss', deviceId: 'boss', userName: 'Boss',
    radioAssignmentReceipts: [receipt, receipt, { ...receipt, planterId: 'p2', publishedAt: 'old' }],
  });
  const saved = (await store.getSettings())?.radioAssignmentReceipts ?? [];
  expect([...radioReadersFor(plan, saved)]).toEqual(['p1']);
  expect(radioReadersFor({ ...plan, version: plan.version + 1 }, saved).size).toBe(0);
  expect(radioReadersFor({ ...plan, blockId: 'other' }, saved).size).toBe(0);
  expect(readersFor(plan, await store.listLog(plan.blockId)).size).toBe(0);
});
