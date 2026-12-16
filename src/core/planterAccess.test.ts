import { MemoryStore } from '../db/memoryStore';
import { makeBackup, parseBackup, restoreBackup, serializeBackup } from './backup';
import { sampleBlock, sampleVersion } from './plan/testFixtures';
import { includesPlanter } from './planterAccess';
import type { DeviceSettings } from './types';

const owner: DeviceSettings = {
  deviceId: 'old', userName: 'Jess', role: 'planter', accountId: 'p1', planterId: 'p1', workspaceId: 'crew-a',
};

it('never derives ownership from a name or another saved planter ID', () => {
  const version = sampleVersion(1);
  expect(includesPlanter(version, { ...owner, userName: 'Renamed' })).toBe(true);
  expect(includesPlanter(version, { ...owner, accountId: 'p3', planterId: 'p3' })).toBe(false);
  expect(includesPlanter(version, { ...owner, planterId: 'p2' })).toBe(false);
  expect(includesPlanter(version, { ...owner, accountId: undefined })).toBe(false);
});

async function backup(settings: DeviceSettings) {
  const s = new MemoryStore();
  await s.saveSettings(settings);
  await s.saveBlock(sampleBlock());
  await s.addVersion(sampleVersion(1));
  return parseBackup(serializeBackup(await makeBackup(s))).file;
}

const maps = { unpack: async (block: ReturnType<typeof sampleBlock>) => ({ block, dropped: [] }), repair: async () => null };

it.each(['crew-boss', 'planter'] as const)('checks %s workspace and account before restoring any data', async (role) => {
  const settings = { ...owner, role };
  const file = await backup(settings);
  const target = new MemoryStore();
  for (const changed of [{ accountId: 'p2' }, { workspaceId: 'crew-b' }, { role: role === 'planter' ? 'crew-boss' as const : 'planter' as const }]) {
    await target.saveSettings({ ...settings, ...changed });
    await expect(restoreBackup(target, file, maps)).rejects.toThrow('workspace');
    expect(await target.listBlocks()).toEqual([]);
  }
  await target.saveSettings({ ...settings, deviceId: 'new' });
  expect((await restoreBackup(target, file, maps)).versionsAdded).toBe(1);
});

it('rejects legacy backups and backups containing plans for someone else', async () => {
  const target = new MemoryStore();
  await target.saveSettings(owner);
  const legacy = await backup({ ...owner, accountId: undefined, workspaceId: undefined });
  await expect(restoreBackup(target, legacy, maps)).rejects.toThrow('workspace');
  const file = await backup(owner);
  file.blocks[0].versions[0].content.planters[0].id = 'legacy-jess';
  await expect(restoreBackup(target, file, maps)).rejects.toThrow('outside');
  expect(await target.listBlocks()).toEqual([]);
});
