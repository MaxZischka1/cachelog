import { OfflineManager } from '@maplibre/maplibre-react-native';
import { sampleBlock } from '../core/plan/testFixtures';
import { downloadOfflineRegion } from './offline';

jest.mock('@maplibre/maplibre-react-native', () => ({
  OfflineManager: {
    getPacks: jest.fn(),
    createPack: jest.fn(),
    deletePack: jest.fn(),
    removeListener: jest.fn(),
  },
}));

const manager = jest.mocked(OfflineManager);
const block = sampleBlock();
const pack = { id: 'new', status: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  (manager.getPacks as jest.Mock).mockResolvedValue([
    { id: 'old', metadata: { blockId: block.id } },
    { id: 'other', metadata: { blockId: 'other' } },
  ]);
});

it('keeps the existing offline pack after an early native error', async () => {
  (manager.createPack as jest.Mock).mockImplementation(async (_, _progress, fail) => {
    fail(pack, { message: 'offline' });
    return pack;
  });
  await expect(downloadOfflineRegion(block, null)).rejects.toThrow('offline');
  expect(manager.deletePack.mock.calls).toEqual([['new']]);
});

it('replaces only the same block after completion and prevents competing refreshes', async () => {
  (manager.createPack as jest.Mock).mockResolvedValue(pack);
  pack.status.mockImplementation(async () => {
    expect(manager.deletePack).not.toHaveBeenCalled();
    return { state: 'complete' };
  });
  const download = downloadOfflineRegion(block, null);
  await expect(downloadOfflineRegion(block, null)).rejects.toThrow('already downloading');
  await download;
  expect(manager.deletePack.mock.calls).toEqual([['old']]);
});

it('clears stalled listeners without removing the earlier pack', async () => {
  jest.useFakeTimers();
  try {
    (manager.createPack as jest.Mock).mockResolvedValue(pack);
    pack.status.mockResolvedValue({ state: 'active' });
    const outcome = expect(downloadOfflineRegion(block, null)).rejects.toThrow('stalled');
    await jest.advanceTimersByTimeAsync(120000);
    await outcome;
    expect(manager.removeListener).toHaveBeenCalledWith('new');
    expect(manager.deletePack.mock.calls).toEqual([['new']]);
  } finally {
    jest.useRealTimers();
  }
});
