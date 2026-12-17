import { bindIdentity, grantFresh, offlineWindow, workspaceFor, type Membership } from './fieldAccess';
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
test('an old server check never locks a crew out of records already on the phone', () => {
  // Crews can be out of coverage for days; a phone clock that jumps back is not a reason either.
  expect(workspaceFor('one', boss, now)).toBe(workspaceFor('one', boss, now - 30 * 86400000));
  expect(workspaceFor('one', planter, now)).toBeTruthy();
});
test('grant freshness drives the reconnect warning, not access', () => {
  expect(grantFresh(boss, now, now + 1000)).toBe(true);
  expect(grantFresh(boss, now, now + offlineWindow('crew-boss'))).toBe(false);
  expect(grantFresh(planter, now, now + offlineWindow('crew-boss'))).toBe(true);
  expect(grantFresh(planter, now, now - 1)).toBe(false);
  expect(grantFresh(null, now, now)).toBe(false);
});
test('local settings cannot change who logged in or become a boss', () => {
  const old = bindIdentity(null, 'one', 'db', planter);
  const edited = { ...old, role: boss.role, planterId: 'other', userName: 'Other' };
  expect(bindIdentity(edited, 'one', 'db', planter)).toEqual(old);
  expect(() => bindIdentity(old, 'other', 'db', planter)).toThrow('mismatch');
});
