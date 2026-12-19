/** Cloud acknowledgement proves server receipt, not that a boss has pulled or approved the tally. */
export type Delivery =
  | { online: false }
  | { online: true; waiting: number; sending: boolean; paused: boolean; last: string };

export function deliveryText(d: Delivery | null): string {
  if (!d) return '';
  if (!d.online) return 'Saved on this phone. Share by file, or use a verified radio link.';
  if (!d.waiting) return 'No updates queued. The boss still needs to sync and review tallies.';
  const n = `${d.waiting} ${d.waiting === 1 ? 'update' : 'updates'}`;
  if (d.paused) return `${n} saved here. Sync paused; reconnect and retry.`;
  if (d.sending) return `Sending ${n}. Saved on this phone.`;
  return `${n} saved here, waiting to sync.`;
}
