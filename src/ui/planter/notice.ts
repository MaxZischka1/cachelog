/** Something that just happened. */
export interface Done {
  id: string;
  text: string;
  canUndo: boolean;
}

/** A second tap that was held back, and the bag-up it would have repeated. */
export interface Held {
  text: string;
  entryId: string | undefined;
}

/**
 * The one message shown beside the day count. A held tap speaks over the last message, and offers
 * Undo only if that would undo the very bag-up it repeated.
 */
export function noticeFor(done: Done | null, held: Held | null): { text: string; held: boolean; canUndo: boolean } | null {
  if (held) return { text: held.text, held: true, canUndo: !!done?.canUndo && done.id === held.entryId };
  return done ? { text: done.text, held: false, canUndo: done.canUndo } : null;
}
