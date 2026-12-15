import { matchPlanter } from './planterMatch';

const crew = [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'Alex R' }, { id: 'c', name: 'Alex T' }];

describe('matchPlanter', () => {
  it('matches the typed name ignoring case and spaces', () => {
    expect(matchPlanter('  sam ', crew)?.id).toBe('a');
  });
  it('does not guess from a partial or ambiguous name', () => {
    expect(matchPlanter('Alex', crew)).toBeUndefined();
    expect(matchPlanter('', crew)).toBeUndefined();
  });
  it('does not guess when two roster names are identical', () => {
    expect(matchPlanter('Sam', [...crew, { id: 'd', name: 'sam' }])).toBeUndefined();
  });
});
