import { deliveryText } from './countDeliveryText';
const connected = { online: true as const, waiting: 0, sending: false, paused: false, last: '5:00' };
test('does not imply the boss has received or approved a server-acknowledged update', () => {
  expect(deliveryText(connected)).toContain('boss still needs to sync and review');
});
test('distinguishes queued, sending and paused', () => {
  expect(deliveryText({...connected, waiting: 1})).toContain('1 update saved');
  expect(deliveryText({...connected, waiting: 2, sending: true})).toContain('Sending 2 updates');
  expect(deliveryText({...connected, waiting: 2, sending: true, paused: true})).toContain('Sync paused');
});
test('unknown and file-only statuses never claim delivery', () => {
  expect(deliveryText(null)).toBe('');
  expect(deliveryText({online:false})).toContain('Saved on this phone');
});
