import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { addedColumns, adopt } from '../scripts/d1-migrate.mjs';

const heatmap = readFileSync(new URL('../migrations/0001_heatmap.sql', import.meta.url), 'utf8');
const all = ['site', 'day', 'page', 'dev', 'x', 'y', 'kind', 'target', 'ph', 'vw', 'tag', 'sec', 'href', 'cta', 'txt'];

test('addedColumns reads every ALTER TABLE ... ADD COLUMN and ignores comments', () => {
  expect(addedColumns(heatmap).map(([, c]) => c)).toEqual(['ph', 'vw', 'tag', 'sec', 'href', 'cta', 'txt']);
  expect(addedColumns('-- ALTER TABLE clicks ADD COLUMN nope INTEGER;\nSELECT 1;')).toEqual([]);
});

test('a migration run by hand is recorded, one never run is applied, a half-run one stops the deploy', () => {
  expect(adopt('0001_heatmap.sql', heatmap, () => all)).toBe('record');
  expect(adopt('0001_heatmap.sql', heatmap, () => all.slice(0, 8))).toBe('apply');
  const half = adopt('0001_heatmap.sql', heatmap, () => [...all.slice(0, 8), 'ph', 'vw']);
  expect(half).toBeInstanceOf(Error);
  expect(half.message).toMatch(/half applied: clicks\.ph, clicks\.vw exist but clicks\.tag/);
  expect(adopt('0002_index.sql', 'CREATE INDEX IF NOT EXISTS i ON clicks (day);', () => all)).toBe('apply');
});

test('the deploy runs the migrations before wrangler deploy, and only after a green CI on main', () => {
  const w = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  expect(w.indexOf('scripts/d1-migrate.mjs')).toBeGreaterThan(0);
  expect(w.indexOf('scripts/d1-migrate.mjs')).toBeLessThan(w.indexOf('wrangler@4 deploy'));
  expect(w).toMatch(/workflows: \[Flisk CI\]/);
  expect(w).toMatch(/conclusion == 'success'/);
});
