// The level of every product, saved once a day (docs/adr/0026).
import { beforeEach, expect, test } from 'bun:test';
import { forget, keepLevels, levelMoves } from '../src/level-days.js';
import { handle } from '../src/index.js';
import { levelsPage } from '../src/levels.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const at = (day) => Date.parse(`${day}T05:00:00Z`);
const product = (site, level) => ({ site, level, people: 12, days: 9, holds: true });
const make = (...products) => async () => ({ products });
beforeEach(forget);

test('a day is saved once, and the first one counts', async () => {
  const env = { DB: sqliteD1() };
  expect(await keepLevels(env, make(product('a.example', 'silver'), { ...product('b.example', 'hypothesis'), people: null, days: null, holds: false }), at('2026-12-28'))).toBe(true);
  forget();
  expect(await keepLevels(env, () => { throw new Error('not asked again'); }, at('2026-12-28'))).toBe(false);
  expect(env.DB.db.query('SELECT * FROM level_days').all()).toEqual([
    { day: '2026-12-28', site: 'a.example', level: 'silver', people: 12, days: 9, holds: 1 },
    { day: '2026-12-28', site: 'b.example', level: 'hypothesis', people: null, days: null, holds: 0 },
  ]);
});

test('a day that could not be worked out is tried again', async () => {
  const env = { DB: sqliteD1() };
  await expect(keepLevels(env, async () => { throw new Error('old file'); }, at('2026-12-28'))).rejects.toThrow('old file');
  expect(await keepLevels(env, make(product('a.example', 'silver')), at('2026-12-28'))).toBe(true);
});

test('more products than fit in one batch are all saved', async () => {
  const env = { DB: sqliteD1() };
  await keepLevels(env, make(...Array.from({ length: 120 }, (_, i) => product(`p${i}.example`, 'silver'))), at('2026-12-28'));
  expect(env.DB.db.query('SELECT COUNT(*) AS n FROM level_days').get().n).toBe(120);
});

test('what moved is the change between two saved days, also over a gap, and only of 90 days', async () => {
  const env = { DB: sqliteD1() };
  for (const [day, a, b] of [['2026-09-01', 'gold', 'gold'], ['2026-12-01', 'experiment', 'silver'], ['2026-12-02', 'silver', 'silver'], ['2026-12-05', 'silver', 'experiment']]) await keepLevels(env, make(product('a.example', a), product('b.example', b)), at(day));
  expect(await levelMoves(env, at('2026-12-28'))).toEqual({ since: '2026-12-01', moves: [
    { day: '2026-12-05', site: 'b.example', from: 'silver', to: 'experiment' },
    { day: '2026-12-02', site: 'a.example', from: 'experiment', to: 'silver' },
  ] });
  expect(await levelMoves({ DB: sqliteD1() }, at('2026-12-28'))).toEqual({ since: null, moves: [] });
});

test('the page says who climbed and who fell', () => {
  const ladder = [{ key: 'experiment', name: 'Experiment', means: '', needs: {} }, { key: 'silver', name: 'Silver', means: '', needs: { people: 10 } }];
  const page = (over) => levelsPage('odykyi', { at: '', ladder, axes: { x: { label: 'People' }, y: { label: 'Days' } }, products: [], ...over });
  const text = page({ since: '2026-12-01', moves: [{ day: '2026-12-05', site: 'b.example', from: 'silver', to: 'experiment' }, { day: '2026-12-02', site: '<i>', from: 'experiment', to: 'silver' }] });
  expect(text).toContain('<b>b.example</b> fell from silver to experiment<small>5 Dec 2026</small>');
  expect(text).toContain('<b>&lt;i&gt;</b> climbed from experiment to silver');
  expect(page({ since: '2026-12-01', moves: [] })).toContain('Nothing has moved yet.');
  expect(page({ since: null, moves: [] })).not.toContain('What moved');
});

test("GEL's request for the issues saves the day, and answers also when that fails", async () => {
  const env = fakeEnv({ DB: sqliteD1() }), later = [], was = globalThis.fetch, now = new Date().toISOString();
  const ladder = [{ key: 'hypothesis', name: 'Hypothesis', means: '', needs: {} }, { key: 'experiment', name: 'Experiment', means: '', needs: { people: 5 } }];
  const ask = async () => { const res = await handle(new Request('https://analytics.flisk.si/api/issues'), env, { waitUntil: (p) => later.push(p) }); await Promise.all(later); return res; };
  const health = (status) => { globalThis.fetch = async (url) => (String(url).includes('site-health.json') ? new Response(JSON.stringify({ at: now, ladder, sites: { 'maps.flisk.si': { repo: 'flisk-sh/maps', holds: true } } }), { status }) : new Response(JSON.stringify({ data: [] }))); };
  try {
    health(500);
    expect((await ask()).status).toBe(200);
    expect(env.DB.db.query('SELECT COUNT(*) AS n FROM level_days').get().n).toBe(0);
    health(200);
    await ask();
    expect(env.DB.db.query('SELECT site, level FROM level_days').all()).toEqual([{ site: 'maps.flisk.si', level: 'hypothesis' }]);
  } finally { globalThis.fetch = was; }
});
