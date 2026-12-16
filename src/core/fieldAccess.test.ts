import { bindIdentity, offlineWindow, workspaceFor, type Membership } from './fieldAccess';
const planter: Membership = { name: 'Taylor', companyName: 'Trees', companyId: 'A', crewName: 'East', crewId: 'B', role: 'planter', status: 'approved' };
const boss = { ...planter, role: 'crew-boss' } as const;
const now = Date.now();
test('no assignment, unknown role or pending review never grants access', () => {
  for (const m of [null, { ...planter, crewId: null }, { ...boss, status: 'pending' }, { ...planter, role: 'admin' }]) {
    expect(workspaceFor('one', m as Membership | null, now)).toBeUndefined();
  }
});
test('a change of identity, role, crew or company always separates local files', () => {
  const files = [workspaceFor('other', planter, now), ...[planter, boss, { ...planter, crewId: 'C' }, { ...planter, companyId: 'Z' }].map(m => workspaceFor('one', m, now))];
  expect(new Set(files).size).toBe(5);
  expect(files.every(f => f && f.length < 43)).toBe(true);
});
test('bounded offline authorization rejects expired grants and clock rollback', () => {
  expect(workspaceFor('one', boss, now, now - 1)).toBeUndefined();
  expect(workspaceFor('one', boss, now, now + 86400000)).toBeUndefined();
  expect(workspaceFor('one', planter, now, now + 86400000)).toBeTruthy();
  expect(workspaceFor('one', planter, now, now + offlineWindow('planter'))).toBeUndefined();
});
test('local settings cannot change who logged in or become a boss', () => {
  const old = bindIdentity(null, 'one', 'db', planter);
  const edited = { ...old, role: boss.role, planterId: 'other', userName: 'Other' };
  expect(bindIdentity(edited, 'one', 'db', planter)).toEqual(old);
  expect(() => bindIdentity(old, 'other', 'db', planter)).toThrow('mismatch');
});
