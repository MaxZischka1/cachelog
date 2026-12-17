/**
 * Undo and redo for the plan editor. Each entry keeps the whole plan content as it was before a
 * change, so undoing is exact however the change was made, and a short label says what it was
 * ("deleted Piece 3"). Plan content is small (a few dozen pieces and caches), so snapshots are cheap.
 */

export interface HistoryEntry<T> {
  label: string;
  value: T;
}

export interface EditHistory<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
}

export const HISTORY_LIMIT = 50;

export function emptyHistory<T>(): EditHistory<T> {
  return { past: [], future: [] };
}

/** Record the content as it was just before a change. A new change clears what could be redone. */
export function recordChange<T>(h: EditHistory<T>, label: string, before: T, limit = HISTORY_LIMIT): EditHistory<T> {
  const past = [...h.past, { label, value: before }];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, future: [] };
}

/**
 * Step back one change. Returns the content to restore, the new history, and the label of the
 * change that was undone, or null when there is nothing to undo.
 */
export function undoStep<T>(h: EditHistory<T>, current: T): { history: EditHistory<T>; restore: T; label: string } | null {
  const last = h.past[h.past.length - 1];
  if (!last) return null;
  return {
    history: { past: h.past.slice(0, -1), future: [{ label: last.label, value: current }, ...h.future] },
    restore: last.value,
    label: last.label,
  };
}

/** Step forward again after an undo. */
export function redoStep<T>(h: EditHistory<T>, current: T): { history: EditHistory<T>; restore: T; label: string } | null {
  const next = h.future[0];
  if (!next) return null;
  return {
    history: { past: [...h.past, { label: next.label, value: current }], future: h.future.slice(1) },
    restore: next.value,
    label: next.label,
  };
}
