/** Synthetic 18-person scenario for tests and product demos. Never use to enroll real accounts.
 * All identifiers, contract labels, positions and records describe a fictional operation. */
import type { Block, LogEntry, PlanContent, PlanVersion } from '../types';
import { ORIGIN, offsetM, rectM } from './testFixtures';

export function pilotFixture(day = '2027-05-10') {
  const blockId = 'synthetic-cedar-18';
  const publishedAt = day + 'T13:00:00.000Z';
  const pricesCents = { Sx: 18, Pl: 16, Fd: 20 };
  const species = ['Sx', 'Pl', 'Fd'];
  const block: Block = {
    id: blockId, name: 'Cedar 18 • synthetic', contract: 'DEMO ONLY',
    pricesCents, createdAt: publishedAt, emergency: { notes: 'Synthetic demo — not emergency instructions.' },
    layers: [{ id: 'demo-boundary', kind: 'vector', name: 'Illustrative access road and perimeter',
      geojson: { type: 'FeatureCollection', features: [
        { type: 'Feature', properties: { name: 'Synthetic boundary' }, geometry: { type: 'Polygon', coordinates: [[...rectM(ORIGIN, 1120, 540), ORIGIN]] } },
        { type: 'Feature', properties: { name: 'Illustrative access road' }, geometry: { type: 'LineString', coordinates: [offsetM(ORIGIN, 0, 265), offsetM(ORIGIN, 1120, 265)] } },
      ] } }],
  };
  const planters = Array.from({ length: 18 }, (_, i) => ({ id: 'demo-planter-' + (i + 1), name: 'Demo planter ' + (i + 1) }));
  const pieces = Array.from({ length: 10 }, (_, i) => ({ id: 'piece-' + (i + 1), name: 'Piece ' + (i + 1),
    polygon: rectM(offsetM(ORIGIN, 20 + (i % 5) * 220, i < 5 ? 15 : 290), 205, 220),
    prescription: { densityPerHa: 1600, spacingM: 2.5, species: [...species] } }));
  const caches = Array.from({ length: 6 }, (_, i) => ({ id: 'cache-' + (i + 1), name: 'Cache ' + (i + 1),
    position: offsetM(ORIGIN, 35 + i * 200, 265), trees: [{ species: species[i % 3], count: 12000 }] }));
  const assignments = planters.map((p, i) => ({ planterId: p.id, pieceId: pieces[i % 10].id, cacheId: caches[i % 6].id }));
  const content: PlanContent = { blockId, day, planters, pieces, caches, assignments,
    hazards: [{ id: 'demo-hazard', kind: 'point', geometry: [offsetM(ORIGIN, 515, 240)], note: 'Illustrative hazard — demo only' }],
    notes: 'Fictional QA scenario. Not a production plan.' };
  const version: PlanVersion = { blockId, version: 1, parentVersion: null, publishedAt, author: 'Demo boss', content };
  const log: LogEntry[] = [];
  const base = (id: string, deviceId = 'demo-boss', author = 'Demo boss', at = '21:00:00.000Z') => ({
    id, blockId, day, createdAt: day + 'T' + at, deviceId, author,
  });
  const totals = [2440, ...Array.from({ length: 13 }, () => 2900), 2710];
  const cacheBagged = caches.map(() => 0);
  totals.forEach((trees, i) => {
    const cache = i % 6;
    cacheBagged[cache] += trees;
    for (let left = trees, n = 0; left > 0; n++) {
      const count = Math.min(left, 300);
      left -= count;
      log.push({ ...base('bag-' + i + '-' + n, 'demo-phone-' + i, planters[i].name,
        String(14 + Math.floor(n / 2)).padStart(2, '0') + ':' + (n % 2 ? '30' : '00') + ':00.000Z'),
        type: 'bagup', planterId: planters[i].id, cacheId: caches[cache].id, trees: [{ species: species[cache % 3], count }] });
    }
  });
  caches.forEach((c, i) => log.push({ ...base('drop-' + i, 'demo-boss', 'Demo boss', '13:30:00.000Z'),
    type: 'cache-drop', cacheId: c.id, trees: [{ species: species[i % 3], count: cacheBagged[i] + (i === 2 ? 350 : 1800) }] }));
  planters.slice(0, 16).forEach((p, i) => log.push({ ...base('read-' + i, 'demo-phone-' + i, p.name, '13:15:00.000Z'),
    type: 'plan-read', planterId: p.id, version: 1, publishedAt }));
  log.push({ ...base('tally-discrepancy'), type: 'tally', planterId: planters[0].id, pieceId: pieces[0].id,
    pricesCents, trees: [{ species: 'Sx', count: 2200 }] });
  log.push({ ...base('cache-low', 'demo-phone-2', planters[2].name), type: 'pin', planterId: planters[2].id,
    cacheId: caches[2].id, kind: 'cache-low', position: caches[2].position, note: 'Synthetic low-cache report' });
  return { block, version, log };
}
