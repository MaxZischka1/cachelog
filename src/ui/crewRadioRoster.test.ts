import { bindCrewRadio, rosterRadios } from './crewRadioRoster';

const first = {
  blockId: 'cedar', planterId: 'sam', peerId: '!00002abc', peerPublicKey: '18'.repeat(32),
};
const second = {
  blockId: 'cedar', planterId: 'alex', peerId: '3def', peerPublicKey: '77'.repeat(32),
};

it('pins named planters on the active block only', () => {
  const bindings = bindCrewRadio(bindCrewRadio([], first, '1'), second, '1');
  expect(bindings[0].peerId).toBe('2abc');
  expect(rosterRadios(bindings, 'cedar', new Set(['alex'])).map(({ planterId, node }) => ({ planterId, node })))
    .toEqual([{ planterId: 'alex', node: 0x3def }]);
  expect(rosterRadios(bindings, 'other', new Set(['alex', 'sam']))).toEqual([]);
});

it('rejects assigning the boss radio or reusing a peer ID or key on the same block', () => {
  expect(() => bindCrewRadio([], first, '2abc')).toThrow();
  expect(() => bindCrewRadio([first], { ...second, peerId: '2abc' }, '1')).toThrow();
  expect(() => bindCrewRadio([first], { ...second, peerPublicKey: first.peerPublicKey }, '1')).toThrow();
});

it('replaces a planter radio without deleting the rest of the roster', () => {
  const replacement = { ...first, peerId: '6abc' };
  expect(bindCrewRadio([first, second], replacement, '1')).toEqual([second, replacement]);
});
