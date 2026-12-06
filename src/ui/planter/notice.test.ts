import { noticeFor } from './notice';

describe('message beside the day count', () => {
  test('nothing to say', () => {
    expect(noticeFor(null, null)).toBeNull();
  });

  test('what was just done, with undo', () => {
    expect(noticeFor({ id: 'a', text: 'Logged +200 Sx', canUndo: true }, null)).toEqual({ text: 'Logged +200 Sx', held: false, canUndo: true });
  });

  test('a message with nothing to undo has no undo', () => {
    expect(noticeFor({ id: 'p', text: 'Plan v2 confirmed', canUndo: false }, null)?.canUndo).toBe(false);
  });

  test('a held double tap keeps undo for the bag-up it repeats', () => {
    expect(noticeFor({ id: 'a', text: 'Logged +200 Sx', canUndo: true }, { text: 'just logged once', entryId: 'a' }))
      .toEqual({ text: 'just logged once', held: true, canUndo: true });
  });

  test('a held double tap never offers to undo something else', () => {
    expect(noticeFor({ id: 'pin', text: 'Pin saved', canUndo: true }, { text: 'just logged once', entryId: 'a' })?.canUndo).toBe(false);
    expect(noticeFor(null, { text: 'just logged once', entryId: 'a' })).toEqual({ text: 'just logged once', held: true, canUndo: false });
  });
});
