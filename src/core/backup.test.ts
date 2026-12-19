import { saveReceivedPlan, blockForVersion } from './fieldSync';
import { loadPlanPrices } from './planPrices';
import { MemoryStore } from '../db/memoryStore';
import {
  backupProblems, BackupFileError, canAdoptFormerDevice, formerDeviceIds, isOwnEntry, describeBackup, makeBackup, parseBackup, restoreBackup, restoreSummary, serializeBackup,
  type BackupMaps,
} from './backup';
import { sampleBlock, samplePlan, sampleVersion } from './plan/testFixtures';
import { sniffFile } from './plan/planFile';
import { makeEntry } from './tally';
import type { DeviceSettings, Draft } from './types';

const maps: BackupMaps = {
  unpack: async (block, images) => {
    const dropped = block.layers.filter((l) => l.kind === 'raster' && !images?.[l.id]).map((l) => l.name);
    return { block: { ...block, layers: block.layers.filter((l) => l.kind !== 'raster' || images?.[l.id]) }, dropped };
  },
  repair: async () => null,
};

const settings = (over: Partial<DeviceSettings> = {}): DeviceSettings => ({ deviceId: 'old-phone', userName: 'Jess', role: 'planter', accountId: 'p1', workspaceId: 'crew', ...over });
const ctx = (deviceId: string) => ({ blockId: 'blk1', day: '2026-05-12', deviceId, author: 'Jess' });
const bag = (deviceId: string, count = 300) => makeEntry('bagup', { planterId: 'p1', cacheId: 'c1', trees: [{ species: 'Sx', count }] }, ctx(deviceId));

async function oldPhone() {
  const s = new MemoryStore();
  await s.saveSettings(settings({ role: 'crew-boss', activeBlockId: 'blk1', crewRadioPeers: [{ blockId: 'blk1', planterId: 'p1', peerId: 'x', peerPublicKey: 'SECRET' }] }));
  await s.saveBlock(sampleBlock());
  await s.addVersion(sampleVersion(1));
  await s.addVersion(sampleVersion(2));
  const draft: Draft = { blockId: 'blk1', baseVersion: 2, content: samplePlan(), updatedAt: '2026-05-12T10:00:00.000Z' };
  await s.saveDraft(draft);
  await s.appendLog([bag('old-phone'), bag('old-phone', 150)]);
  return s;
}

async function newPhone() {
  const s = new MemoryStore();
  await s.saveSettings(settings({ deviceId: 'new-phone', role: 'crew-boss' }));
  return s;
}

const roundTrip = async (s: MemoryStore) => parseBackup(serializeBackup(await makeBackup(s)));

describe('backup file', () => {
  test('carries blocks, versions, draft and log, and none of the radio settings', async () => {
    const text = serializeBackup(await makeBackup(await oldPhone()));
    expect(sniffFile(text)).toBe('backup');
    expect(text).not.toContain('SECRET');
    const { file, damaged } = parseBackup(text);
    expect(damaged).toEqual([]);
    expect(describeBackup(file)).toEqual({ blocks: 1, versions: 2, entries: 2, drafts: 1 });
  });

  test('is refused when it is not a backup, damaged, or from a newer app', () => {
    expect(() => parseBackup('{')).toThrow(BackupFileError);
    expect(() => parseBackup('{"format":"cachelog-plan"}')).toThrow("isn't a Blockline backup");
    expect(() => parseBackup('{"format":"cachelog-backup","formatVersion":2}')).toThrow('newer version');
    expect(() => parseBackup('{"format":"cachelog-backup","formatVersion":1}')).toThrow('damaged');
  });

  test('a damaged part is left out and listed, the rest still restores', async () => {
    const file = JSON.parse(serializeBackup(await makeBackup(await oldPhone())));
    file.blocks[0].versions[1].content.caches = 'nope';
    file.blocks[0].log.push({ id: 'junk', type: 'bagup' });
    const { file: parsed, damaged } = parseBackup(JSON.stringify(file));
    expect(damaged).toHaveLength(2);
    expect(describeBackup(parsed)).toMatchObject({ versions: 1, entries: 2 });
    expect(backupProblems(await makeBackup(await oldPhone()))).toEqual([]);
  });
});

describe('restoring', () => {
  test('brings everything onto an empty phone but keeps that phone its own', async () => {
    const target = await newPhone();
    const { file } = await roundTrip(await oldPhone());
    const report = await restoreBackup(target, file, maps);
    expect(report).toMatchObject({ blocksAdded: ['Block 42'], versionsAdded: 2, entriesAdded: 2, draftsAdded: 1 });
    expect(await target.listVersions('blk1')).toHaveLength(2);
    expect(await target.getDraft('blk1')).not.toBeNull();
    const after = await target.getSettings();
    expect(after).toMatchObject({ deviceId: 'new-phone', role: 'crew-boss', activeBlockId: 'blk1' });
    expect(after?.crewRadioPeers).toBeUndefined();
    // Attribution stays with the phone that logged it.
    expect((await target.listLog('blk1')).every((e) => e.deviceId === 'old-phone')).toBe(true);
  });

  test('doing it twice adds nothing the second time', async () => {
    const target = await newPhone();
    const { file } = await roundTrip(await oldPhone());
    await restoreBackup(target, file, maps);
    const again = await restoreBackup(target, file, maps);
    expect(again).toMatchObject({ blocksAdded: [], versionsAdded: 0, entriesAdded: 0, draftsAdded: 0 });
    expect(restoreSummary(again, [], { fromAnotherPhone: false, role: 'planter' }).message).toContain('Nothing new');
  });

  test('log entries are matched by id and new ones are added', async () => {
    const source = await oldPhone();
    const { file } = await roundTrip(source);
    const target = await newPhone();
    await target.saveBlock(sampleBlock());
    await target.appendLog([...(await source.listLog('blk1')), bag('new-phone', 50)]);
    // The same entries are already here; only a later one on the old phone is new.
    const late = bag('old-phone', 75);
    file.blocks[0].log.push(late);
    const report = await restoreBackup(target, file, maps);
    expect(report.entriesAdded).toBe(1);
    expect(await target.listLog('blk1')).toHaveLength(4);
  });

  test('never changes a newer plan, an existing block or an existing draft', async () => {
    const target = await newPhone();
    const local = sampleBlock();
    local.name = 'Renamed here';
    await target.saveBlock(local);
    await target.addVersion(sampleVersion(1));
    await target.addVersion(sampleVersion(2));
    await target.addVersion(sampleVersion(3));
    const mine: Draft = { blockId: 'blk1', baseVersion: 3, content: samplePlan(), updatedAt: '2026-05-13T00:00:00.000Z' };
    await target.saveDraft(mine);
    const { file } = await roundTrip(await oldPhone());
    const report = await restoreBackup(target, file, maps);
    expect(report).toMatchObject({ blocksAdded: [], versionsAdded: 0, draftsAdded: 0 });
    expect((await target.getBlock('blk1'))?.name).toBe('Renamed here');
    expect((await target.getLatestVersion('blk1'))?.version).toBe(3);
    expect(await target.getDraft('blk1')).toEqual(mine);
  });

  test('a plan history that differs is kept as it is on this phone', async () => {
    const target = await newPhone();
    await target.saveBlock(sampleBlock());
    const other = sampleVersion(2);
    other.publishedAt = '2026-05-12T20:00:00.000Z';
    await target.addVersion(other);
    const { file } = await roundTrip(await oldPhone());
    const report = await restoreBackup(target, file, maps);
    expect(report.versionsAdded).toBe(0);
    expect(report.notes[0]).toContain('history differs');
    expect(await target.getVersion('blk1', 2)).toEqual(other);
    expect(report.entriesAdded).toBe(2);
  });

  test('a newer backup adds the plans this phone has not seen', async () => {
    const target = await newPhone();
    await target.saveBlock(sampleBlock());
    await target.addVersion(sampleVersion(1));
    const { file } = await roundTrip(await oldPhone());
    expect((await restoreBackup(target, file, maps)).versionsAdded).toBe(1);
    expect((await target.getLatestVersion('blk1'))?.version).toBe(2);
  });

  test('a draft whose base plan is missing is not restored', async () => {
    const target = await newPhone();
    const { file } = await roundTrip(await oldPhone());
    file.blocks[0].versions = file.blocks[0].versions.filter((v) => v.version === 1);
    const report = await restoreBackup(target, file, maps);
    expect(report.draftsAdded).toBe(0);
    expect(await target.getDraft('blk1')).toBeNull();
  });

  test('map layers without a picture are dropped and reported', async () => {
    const target = await newPhone();
    const { file } = await roundTrip(await oldPhone());
    const report = await restoreBackup(target, file, maps);
    expect((await target.getBlock('blk1'))?.layers.map((l) => l.kind)).toEqual(['vector']);
    expect(report.notes.join()).toContain('Block map');
  });

  test('log entries of a damaged block are still kept', async () => {
    const target = await newPhone();
    const raw = JSON.parse(serializeBackup(await makeBackup(await oldPhone())));
    raw.blocks[0].block.pricesCents = 'bad';
    const { file, damaged } = parseBackup(JSON.stringify(raw));
    expect(damaged[0]).toContain('only its log entries');
    const report = await restoreBackup(target, file, maps);
    expect(report).toMatchObject({ blocksAdded: [], entriesAdded: 2 });
    expect(await target.getBlock('blk1')).toBeNull();
  });
});

describe('restoreSummary', () => {
  test('warns a planter about bag-ups that keep the old phone\'s name', () => {
    const empty = { blocksAdded: [], versionsAdded: 0, entriesAdded: 4, draftsAdded: 0, mapsRestored: 0, formerDeviceAdopted: false, notes: [] };
    expect(restoreSummary(empty, [], { fromAnotherPhone: true, role: 'planter' }).message).toContain('a shared file');
    expect(restoreSummary(empty, [], { fromAnotherPhone: true, role: 'crew-boss' }).message).not.toContain('a shared file');
    expect(restoreSummary(empty, ['x'], { fromAnotherPhone: false, role: 'planter' }).title).toBe('Backup restored, with problems');
  });
});

describe('former phone of the same planter', () => {
  const planterPhone = async (over: Partial<DeviceSettings> = {}) => {
    const s = new MemoryStore();
    await s.saveSettings(settings({ deviceId: 'new-phone', planterId: 'p1', ...over }));
    return s;
  };
  const backupFrom = async (over: Partial<DeviceSettings> = {}) => {
    const s = await oldPhone();
    await s.deleteDraft('blk1');
    await s.saveSettings(settings({ planterId: 'p1', activeBlockId: 'blk1', ...over }));
    return (await roundTrip(s)).file;
  };

  test('the backup records which planter it was; a boss backup does not', async () => {
    expect((await backupFrom()).from.planterId).toBe('p1');
    expect((await backupFrom({ role: 'crew-boss' })).from.planterId).toBeUndefined();
  });

  test('is adopted only when the same planter restores on a planter phone and says so', async () => {
    const file = await backupFrom();
    const target = await planterPhone();
    const report = await restoreBackup(target, file, maps, { adoptFormerDevice: true });
    expect(report.formerDeviceAdopted).toBe(true);
    const s = (await target.getSettings())!;
    expect(s.deviceId).toBe('new-phone');
    expect(s.formerDevices).toEqual([{ deviceId: 'old-phone', planterId: 'p1' }]);
    expect(formerDeviceIds(s)).toEqual(['old-phone']);
    expect(isOwnEntry(bag('old-phone'), s)).toBe(true);
    expect(isOwnEntry(bag('someone-else'), s)).toBe(false);
    // Twice gives the same list; entries keep their original deviceId.
    await restoreBackup(target, file, maps, { adoptFormerDevice: true });
    expect((await target.getSettings())!.formerDevices).toHaveLength(1);
    expect((await target.listLog('blk1')).every((e) => e.deviceId === 'old-phone')).toBe(true);
  });

  test('not adopted without the confirmation', async () => {
    const target = await planterPhone();
    expect((await restoreBackup(target, await backupFrom(), maps)).formerDeviceAdopted).toBe(false);
    expect((await target.getSettings())!.formerDevices).toBeUndefined();
  });

  test('never adopted on a boss phone, even when the caller asks', async () => {
    const file = await backupFrom();
    const boss = await planterPhone({ role: 'crew-boss', planterId: undefined });
    expect(canAdoptFormerDevice(file, (await boss.getSettings())!)).toBe(false);
    await expect(restoreBackup(boss, file, maps, { adoptFormerDevice: true })).rejects.toThrow(BackupFileError);
    expect((await boss.getSettings())!.formerDevices).toBeUndefined();
  });

  test('never adopted for another planter, a boss backup, or this phone\'s own ID', async () => {
    const mine = settings({ deviceId: 'new-phone', planterId: 'p1' });
    expect(canAdoptFormerDevice(await backupFrom({ planterId: 'p2' }), mine)).toBe(false);
    expect(canAdoptFormerDevice(await backupFrom({ role: 'crew-boss' }), mine)).toBe(false);
    expect(canAdoptFormerDevice(await backupFrom(), { ...mine, deviceId: 'old-phone' })).toBe(false);
    expect(canAdoptFormerDevice(await backupFrom(), { ...mine, planterId: undefined })).toBe(false);
  });

  test('an older backup without a planter cannot establish ownership', async () => {
    const file = await backupFrom();
    delete file.from.planterId;
    const mine = settings({ deviceId: 'new-phone', planterId: 'p1' });
    expect(canAdoptFormerDevice(file, mine)).toBe(false);
    expect(canAdoptFormerDevice(file, { ...mine, planterId: 'p2' })).toBe(false);
    file.blocks[0].log = [];
    expect(canAdoptFormerDevice(file, mine)).toBe(false);
  });

  test('a backup whose phone also logged for another planter is refused', async () => {
    const file = await backupFrom();
    file.blocks[0].log.push(makeEntry('bagup', { planterId: 'p2', cacheId: 'c1', trees: [{ species: 'Sx', count: 1 }] }, ctx('old-phone')));
    expect(canAdoptFormerDevice(file, settings({ deviceId: 'new-phone', planterId: 'p1' }))).toBe(false);
  });

  test('stops counting if this phone becomes another planter or a boss', () => {
    const s = settings({ deviceId: 'new-phone', planterId: 'p1', formerDevices: [{ deviceId: 'old-phone', planterId: 'p1' }] });
    expect(isOwnEntry(bag('old-phone'), s)).toBe(true);
    expect(isOwnEntry(bag('old-phone'), { ...s, planterId: 'p2' })).toBe(false);
    expect(isOwnEntry(bag('old-phone'), { ...s, role: 'crew-boss' })).toBe(false);
  });

  test('an old-phone entry naming a different planter is not counted', () => {
    const s = settings({ deviceId: 'new-phone', planterId: 'p1', formerDevices: [{ deviceId: 'old-phone', planterId: 'p1' }] });
    const other = makeEntry('bagup', { planterId: 'p2', cacheId: 'c1', trees: [{ species: 'Sx', count: 5 }] }, ctx('old-phone'));
    expect(isOwnEntry(other, s)).toBe(false);
  });

  test('the summary says sync and shared files include them once adopted', () => {
    const r = { blocksAdded: [], versionsAdded: 0, entriesAdded: 2, draftsAdded: 0, mapsRestored: 0, formerDeviceAdopted: true, notes: [] };
    const msg = restoreSummary(r, [], { fromAnotherPhone: true, role: 'planter' }).message;
    expect(msg).toContain('now count as yours');
    expect(msg).not.toContain('send this backup file');
  });
});

test('restores earlier rates and map versions offline without replacing existing snapshots', async () => {
  const source = await newPhone();
  await saveReceivedPlan(source, sampleBlock(), sampleVersion(1));
  const later = { ...sampleBlock(), name: 'Tomorrow', pricesCents: { Sx: 27 } };
  await saveReceivedPlan(source, later, sampleVersion(2, { ...samplePlan(), day: '2026-05-13' }));
  const { file, damaged } = await roundTrip(source);
  expect(damaged).toEqual([]);
  file.blocks[0].images = { L1: 'shared-map' };
  const target = await newPhone();
  await restoreBackup(target, file, maps);
  expect(await blockForVersion(target, 'blk1', 1)).toEqual(sampleBlock());
  const rates = await loadPlanPrices(target);
  expect(rates('blk1', '2026-05-12')?.pricesCents.Sx).toBe(18);
  expect(rates('blk1', '2026-05-13')?.pricesCents.Sx).toBe(27);
  file.blocks[0].snapshots![0].block.pricesCents.Sx = 100;
  await restoreBackup(target, file, maps);
  expect((await blockForVersion(target, 'blk1', 1))?.pricesCents.Sx).toBe(18);
});
