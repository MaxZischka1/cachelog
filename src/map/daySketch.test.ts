import { parsePlanFile } from '../core/plan';
import { buildPlanFeatures } from './features';

declare const require: (name: string) => { readFileSync(path: string, encoding: string): string };
const { readFileSync } = require("node:fs");
it('opens the shared daily sketch with its arrowhead, labels and cache-only crew member', () => {
  const example = "docs/examples/cedar-day-sketch.cachelog";
  const { version } = parsePlanFile(readFileSync(example, 'utf8'));
  const layers = buildPlanFeatures(version.content);
  expect(layers.sketchLines.features).toHaveLength(4);
  expect(layers.sketchLabels.features.map(f => f.properties?.label)).toEqual([
    'Flagged timber edge', 'Work uphill', 'Wet draw',
  ]);
  const westCache = layers.caches.features.find(f => f.properties?.id === 'cache-1');
  expect(westCache?.properties?.label).toContain('Sam, Jo');
});
