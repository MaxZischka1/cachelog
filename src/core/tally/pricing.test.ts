import { MemoryStore } from '../../db/memoryStore';
import { makeBackup, parseBackup, restoreBackup, serializeBackup, type BackupMaps } from '../backup';
import { sampleBlock, sampleVersion } from '../plan/testFixtures';
import type { Block, LogEntry, PlanContent, TallyEntry } from '../types';
import { daySummary, isValidLogEntry, makeEntry, payrollCsv, planterDays, pricesToSave, tallyPricesCents, voidEntry } from './index';

const DAY = '2026-05-12';
const ctx = { blockId: 'blk1', day: DAY, deviceId: 'boss', author: 'Boss' };
const plan: PlanContent = {
  blockId: 'blk1', day: DAY, planters: [{ id: 'p1', name: 'Jess' }], caches: [],
  pieces: [{ id: 'pc1', name: 'Piece 1', polygon: [[-122.75, 53.9], [-122.749, 53.9], [-122.749, 53.901]] }],
  assignments: [], hazards: [],
};
const block = (prices: Record<string, number>): Block => ({ id: 'blk1', name: 'B', pricesCents: prices, emergency: {}, layers: [], createdAt: '2026-05-01T00:00:00.000Z' });
const tally = (count: number, pricesCents?: Record<string, number>): TallyEntry =>
  makeEntry('tally', { planterId: 'p1', pieceId: 'pc1', trees: [{ species: 'Sx', count }], ...(pricesCents ? { pricesCents } : {}) }, ctx);

describe('tally prices', () => {
  test('an old entry without prices uses the block price', () => {
    const t = tally(1000);
    expect(tallyPricesCents(t, block({ Sx: 16 }))).toEqual({ Sx: 16 });
    expect(planterDays(plan, block({ Sx: 16 }), [t])[0].earningsCents).toBe(16000);
    // old entries follow the block price, exactly as before
    expect(planterDays(plan, block({ Sx: 20 }), [t])[0].earningsCents).toBe(20000);
  });

  test('a new entry keeps its price after the block price changes', () => {
    const t = tally(1000, pricesToSave(block({ Sx: 16 })));
    const later = block({ Sx: 20 });
    expect(planterDays(plan, later, [t])[0].earningsCents).toBe(16000);
    expect(daySummary(plan, later, [t]).earningsCents).toBe(16000);
  });

  test('pricesToSave copies, so editing the block later cannot reach the entry', () => {
    const b = block({ Sx: 16 });
    const saved = pricesToSave(b);
    b.pricesCents.Sx = 99;
    expect(saved).toEqual({ Sx: 16 });
  });

  test('mixed old and new entries, summary and payroll CSV', () => {
    const log: LogEntry[] = [tally(1000, { Sx: 16 }), tally(500), tally(200, { Sx: 18 })];
    const s = daySummary(plan, block({ Sx: 20 }), log);
    expect(s.earningsCents).toBe(16000 + 10000 + 3600);
    expect(payrollCsv(s)).toBe('day,planter,trees,earnings\r\n2026-05-12,Jess,1700,296.00\r\n');
  });

  test('fractional prices round once over the day, as before', () => {
    const log = [tally(1, { Sx: 14.5 }), tally(1, { Sx: 14.5 })];
    expect(planterDays(plan, block({}), log)[0].earningsCents).toBe(29);
  });

  test('a species missing from the entry prices is flagged, not borrowed from the block', () => {
    const d = planterDays(plan, block({ Sx: 20 }), [tally(10, { Pl: 14 })])[0];
    expect(d.earningsCents).toBe(0);
    expect(d.flags).toContain('No price for Sx');
  });

  test('payroll stops on partial rates until a correction replaces the affected tally', () => {
    const original = tally(300, {});
    const paid = tally(200, { Sx: 16 });
    const later = block({ Sx: 21 });
    const partial = daySummary(plan, later, [original, paid]);
    expect(partial.planters[0].unpriced).toEqual(['Sx']);
    expect(() => payrollCsv(partial)).toThrow('Jess (Sx)');
    const corrected = [original, paid, voidEntry(original, 'Wrong rate', ctx), tally(300, { Sx: 18 })];
    expect(payrollCsv(daySummary(plan, later, corrected))).toContain('Jess,500,86.00');
    expect(payrollCsv(daySummary(plan, later, [tally(10, { Sx: 0 })]))).toContain('Jess,10,0.00');
  });

  test('log validation accepts the new field and rejects a bad one', () => {
    expect(isValidLogEntry(tally(5, { Sx: 16 }), 'blk1')).toBe(true);
    expect(isValidLogEntry(tally(5), 'blk1')).toBe(true);
    expect(isValidLogEntry({ ...tally(5), pricesCents: { Sx: 'x' } }, 'blk1')).toBe(false);
    expect(isValidLogEntry({ ...tally(5), pricesCents: [1] }, 'blk1')).toBe(false);
  });

  test('backup carries the saved prices', async () => {
    const maps: BackupMaps = { unpack: async (b) => ({ block: b, dropped: [] }), repair: async () => null };
    const s = new MemoryStore();
    await s.saveSettings({ deviceId: 'd', userName: 'Boss', role: 'crew-boss', accountId: 'boss', workspaceId: 'crew' });
    await s.saveBlock(sampleBlock());
    await s.addVersion(sampleVersion(1));
    const t = tally(300, { Sx: 17 });
    await s.appendLog([t]);
    const { file } = parseBackup(serializeBackup(await makeBackup(s)));
    const fresh = new MemoryStore();
    await fresh.saveSettings({ deviceId: 'n', userName: 'Boss', role: 'crew-boss', accountId: 'boss', workspaceId: 'crew' });
    await restoreBackup(fresh, file, maps);
    const got = (await fresh.listLog('blk1')).find((e) => e.id === t.id) as TallyEntry;
    expect(got.pricesCents).toEqual({ Sx: 17 });
  });
});

describe('payroll CSV for planters not yet tallied', () => {
  test('a missing tally stays blank alongside an entered tally even without a crew file', () => {
    const roster = { ...plan, planters: [...plan.planters, { id: 'p2', name: 'Jo' }] };
    const s = daySummary(roster, block({ Sx: 18 }), [tally(200)]);
    expect(payrollCsv(s)).toBe('day,planter,trees,earnings\r\n2026-05-12,Jess,200,36.00\r\n2026-05-12,Jo,,\r\n');
  });

  test('a planter with bag-ups and no tally has empty cells, not 0', () => {
    const bag = makeEntry('bagup', { planterId: 'p1', cacheId: 'c1', trees: [{ species: 'Sx', count: 300 }] }, { ...ctx, deviceId: 'phone' }) as LogEntry;
    const s = daySummary(plan, block({ Sx: 16 }), [bag]);
    expect(payrollCsv(s)).toBe('day,planter,trees,earnings\r\n2026-05-12,Jess,,\r\n');
  });
});
