export interface RadioStatusState {
  boss: boolean;
  connected: boolean;
  reconnecting: boolean;
  /** A radio has been set up on this phone for the block. */
  paired: boolean;
  /** Field entries the boss phone has not receipted over radio. */
  pending: number;
  /** Field entries that can only travel in the crew update file. */
  fileOnly: number;
}

/**
 * The status bar's line. It never suggests something is on its way when there is no radio to carry
 * it. Sharing a file does not change these counts, so none of the wording says "not sent".
 */
export function radioStatusText(s: RadioStatusState): string {
  if (!s.connected && !s.reconnecting && !s.paired) {
    const held = s.boss ? 0 : s.pending + s.fileOnly;
    return held ? `No radio · ${held} ${held === 1 ? 'entry' : 'entries'} saved on this phone` : 'No radio set up';
  }
  const parts = [s.connected ? 'Radio connected' : s.reconnecting ? 'Reconnecting radio' : 'Radio offline'];
  if (!s.boss && s.pending) parts.push(`${s.pending} without radio receipt`);
  if (!s.boss && s.fileOnly) parts.push(`${s.fileOnly} by file only`);
  if (!s.connected && !s.reconnecting) parts.push('Tap to connect');
  return parts.join(' · ');
}
