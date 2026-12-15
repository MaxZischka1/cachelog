import { bossRadioChanged, bossRadioFields, bossRadioOf, planterHolds, radioLabel, recordPlanReport } from './crewJoin';

const key = new Uint8Array(32).fill(7);

describe('boss radio in the plan file', () => {
  it('reads a valid identity and ignores missing or malformed ones', () => {
    const fields = bossRadioFields(0xb0b0b0b0, key);
    expect(bossRadioOf({ bossRadio: fields })).toEqual({ node: 0xb0b0b0b0, key });
    expect(bossRadioOf({})).toBeNull();
    expect(bossRadioOf(null)).toBeNull();
    expect(bossRadioOf({ bossRadio: { node: 'zz', publicKey: fields.publicKey } })).toBeNull();
    expect(bossRadioOf({ bossRadio: { node: fields.node, publicKey: 'abcd' } })).toBeNull();
    expect(bossRadioOf({ bossRadio: { node: fields.node, publicKey: '0'.repeat(64) } })).toBeNull();
    expect(bossRadioOf({ bossRadio: { node: 5 as never, publicKey: fields.publicKey } })).toBeNull();
  });

  it('detects a changed boss radio against what is saved', () => {
    const f = bossRadioOf({ bossRadio: bossRadioFields(0xb0b0b0b0, key) })!;
    const saved = { peerId: 'b0b0b0b0', peerPublicKey: bossRadioFields(1, key).publicKey };
    expect(bossRadioChanged(saved, f)).toBe(false);
    expect(bossRadioChanged({ ...saved, peerId: 'b0b0b0b1' }, f)).toBe(true);
    expect(bossRadioChanged({ ...saved, peerPublicKey: bossRadioFields(1, new Uint8Array(32).fill(8)).publicKey }, f)).toBe(true);
    expect(bossRadioChanged(undefined, f)).toBe(false);
  });

  it('labels a radio by the last four digits', () => {
    expect(radioLabel(0x12347f3a)).toBe('7F3A');
    expect(radioLabel(0x3a)).toBe('003A');
  });
});

describe('plan reports', () => {
  const report = (version: number, publishedAt = 'p1') => ({ blockId: 'b', planterId: 'sam', version, publishedAt, heardAt: 'now' });
  it('keeps the newest per planter and never goes backwards', () => {
    let list = recordPlanReport(undefined, report(2));
    list = recordPlanReport(list, report(3));
    expect(list).toHaveLength(1);
    expect(list[0].version).toBe(3);
    expect(recordPlanReport(list, report(2))[0].version).toBe(3);
    expect(recordPlanReport(list, { ...report(1), planterId: 'kit' })).toHaveLength(2);
  });

  it('unlocks a baseline only for that exact publication', () => {
    const list = [report(2, 'p2')];
    const base = { blockId: 'b', version: 2, publishedAt: 'p2' };
    expect(planterHolds(list, base, 'sam')).toBe(true);
    expect(planterHolds(list, { ...base, publishedAt: 'other' }, 'sam')).toBe(false);
    expect(planterHolds(list, { ...base, version: 3 }, 'sam')).toBe(false);
    expect(planterHolds(list, base, 'kit')).toBe(false);
    expect(planterHolds(undefined, base, 'sam')).toBe(false);
  });
});
