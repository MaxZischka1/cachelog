import { filterByName, needsSearch, sortByName } from './names';

const p = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }));
const namesOf = (list: { name: string }[]) => list.map((x) => x.name);

describe('planter names', () => {
  test('are listed A-Z, ignoring case and accents', () => {
    expect(namesOf(sortByName(p('zoe', 'Émile', 'Bo', 'eli', 'Fern')))).toEqual(['Bo', 'eli', 'Émile', 'Fern', 'zoe']);
  });

  test('sorting leaves the plan’s own order alone', () => {
    const roster = p('Zoe', 'Bo');
    sortByName(roster);
    expect(namesOf(roster)).toEqual(['Zoe', 'Bo']);
  });

  test('search matches any part of a name, ignoring case, accents and outer spaces', () => {
    const roster = p('Émile Roy', 'Jess', 'Roya');
    expect(namesOf(filterByName(roster, ' emi '))).toEqual(['Émile Roy']);
    expect(namesOf(filterByName(roster, 'ROY'))).toEqual(['Émile Roy', 'Roya']);
    expect(namesOf(filterByName(roster, ''))).toEqual(['Émile Roy', 'Jess', 'Roya']);
    expect(filterByName(roster, 'zed')).toEqual([]);
  });

  test('a search field appears only past 12 names', () => {
    expect(needsSearch(12)).toBe(false);
    expect(needsSearch(13)).toBe(true);
  });
});
