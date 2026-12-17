import { BASEMAP_TILES, basemapFor, CANADA_BASEMAP_TILES, inCanada } from './style';

describe('inCanada', () => {
  it.each([
    ['Whitecourt, AB', [-115.68, 54.14]],
    ['Grande Prairie, AB', [-118.8, 55.17]],
    ['Prince George, BC', [-122.75, 53.92]],
    ['Victoria, BC', [-123.37, 48.43]],
    ['Thunder Bay, ON', [-89.25, 48.38]],
    ['Sudbury, ON', [-81, 46.5]],
    ['Montreal, QC', [-73.57, 45.5]],
    ['Fredericton, NB', [-66.64, 45.96]],
    ['Prince Rupert, BC', [-130.32, 54.31]],
    ['Atlin, BC', [-133.7, 59.6]],
  ])('%s is in Canada', (_name, at) => expect(inCanada(at as [number, number])).toBe(true));

  it.each([
    ['Missoula, MT', [-114, 46.87]],
    ['Seattle, WA', [-122.33, 47.6]],
    ['Duluth, MN', [-92.1, 46.78]],
    ['Bangor, ME', [-68.77, 44.8]],
    ['Juneau, AK', [-134.4, 58.3]],
    ['Anchorage, AK', [-149.9, 61.2]],
  ])('%s is not', (_name, at) => expect(inCanada(at as [number, number])).toBe(false));
});

describe('basemapFor', () => {
  it('uses NRCan in Canada and USGS elsewhere or when the place is unknown', () => {
    expect(basemapFor([-115.68, 54.14])).toBe(CANADA_BASEMAP_TILES);
    expect(basemapFor([-114, 46.87])).toBe(BASEMAP_TILES);
    expect(basemapFor(null)).toBe(BASEMAP_TILES);
  });
});
