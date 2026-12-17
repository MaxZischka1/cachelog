import { emptyHistory, recordChange, redoStep, undoStep } from './editHistory';

describe('plan edit history', () => {
  it('undoes changes in reverse order and redoes them forward', () => {
    let h = emptyHistory<number>();
    let value = 0;
    h = recordChange(h, 'add one', value); value = 1;
    h = recordChange(h, 'add two', value); value = 3;

    const u1 = undoStep(h, value)!;
    expect(u1.label).toBe('add two');
    expect(u1.restore).toBe(1);
    h = u1.history; value = u1.restore;

    const u2 = undoStep(h, value)!;
    expect(u2.restore).toBe(0);
    h = u2.history; value = u2.restore;
    expect(undoStep(h, value)).toBeNull();

    const r1 = redoStep(h, value)!;
    expect(r1.label).toBe('add one');
    expect(r1.restore).toBe(1);
    h = r1.history; value = r1.restore;
    const r2 = redoStep(h, value)!;
    expect(r2.restore).toBe(3);
    expect(redoStep(r2.history, r2.restore)).toBeNull();
  });

  it('a new change after an undo clears redo', () => {
    let h = recordChange(emptyHistory<string>(), 'first', 'a');
    h = undoStep(h, 'b')!.history;
    expect(h.future).toHaveLength(1);
    h = recordChange(h, 'other', 'a');
    expect(h.future).toHaveLength(0);
    expect(redoStep(h, 'c')).toBeNull();
  });

  it('keeps only the most recent changes', () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < 10; i++) h = recordChange(h, `c${i}`, i, 4);
    expect(h.past.map((e) => e.value)).toEqual([6, 7, 8, 9]);
  });
});
