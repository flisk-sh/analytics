// The stage of every product, saved once a day (docs/adr/0026).
import { beforeEach, expect, test } from 'bun:test';
import { forget, keepStages, stageMoves } from '../src/stage-days.js';
import { handle } from '../src/index.js';
import { stagesPage } from '../src/stages.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const at = (day) => Date.parse(`${day}T05:00:00Z`);
const product = (site, stage) => ({ site, stage, people: 12, days: 9, holds: true });
const make = (...products) => async () => ({ products });
beforeEach(forget);

test('a day is saved once, and the first one counts', async () => {
  const env = { DB: sqliteD1() };
  expect(await keepStages(env, make(product('a.example', 'introduction'), { ...product('b.example', 'discovery'), people: null, days: null, holds: false }), at('2026-12-28'))).toBe(true);
  forget();
  expect(await keepStages(env, () => { throw new Error('not asked again'); }, at('2026-12-28'))).toBe(false);
  expect(env.DB.db.query('SELECT * FROM stage_days').all()).toEqual([
    { day: '2026-12-28', site: 'a.example', stage: 'introduction', people: 12, days: 9, holds: 1 },
    { day: '2026-12-28', site: 'b.example', stage: 'discovery', people: null, days: null, holds: 0 },
  ]);
});

test('a day that could not be worked out is tried again', async () => {
  const env = { DB: sqliteD1() };
  await expect(keepStages(env, async () => { throw new Error('old file'); }, at('2026-12-28'))).rejects.toThrow('old file');
  expect(await keepStages(env, make(product('a.example', 'introduction')), at('2026-12-28'))).toBe(true);
});

test('more products than fit in one batch are all saved', async () => {
  const env = { DB: sqliteD1() };
  await keepStages(env, make(...Array.from({ length: 120 }, (_, i) => product(`p${i}.example`, 'introduction'))), at('2026-12-28'));
  expect(env.DB.db.query('SELECT COUNT(*) AS n FROM stage_days').get().n).toBe(120);
});

test('what moved is the change between two saved days, also over a gap, and only of 90 days', async () => {
  const env = { DB: sqliteD1() };
  for (const [day, a, b] of [['2026-09-01', 'fit', 'fit'], ['2026-12-01', 'validation', 'introduction'], ['2026-12-02', 'introduction', 'introduction'], ['2026-12-05', 'introduction', 'validation']]) await keepStages(env, make(product('a.example', a), product('b.example', b)), at(day));
  expect(await stageMoves(env, at('2026-12-28'))).toEqual({ since: '2026-12-01', moves: [
    { day: '2026-12-05', site: 'b.example', from: 'introduction', to: 'validation' },
    { day: '2026-12-02', site: 'a.example', from: 'validation', to: 'introduction' },
  ] });
  expect(await stageMoves({ DB: sqliteD1() }, at('2026-12-28'))).toEqual({ since: null, moves: [] });
});

test('the page says who climbed and who fell', () => {
  const stages = [{ key: 'validation', name: 'Validation', means: '', needs: {} }, { key: 'introduction', name: 'Introduction', means: '', needs: { people: 10 } }];
  const page = (over) => stagesPage('odykyi', { at: '', stages, axes: { x: { label: 'People' }, y: { label: 'Days' } }, products: [], ...over });
  const text = page({ since: '2026-12-01', moves: [{ day: '2026-12-05', site: 'b.example', from: 'introduction', to: 'validation' }, { day: '2026-12-02', site: '<i>', from: 'validation', to: 'introduction' }] });
  expect(text).toContain('<b>b.example</b> fell from introduction to validation<small>5 Dec 2026</small>');
  expect(text).toContain('<b>&lt;i&gt;</b> climbed from validation to introduction');
  expect(page({ since: '2026-12-01', moves: [] })).toContain('Nothing has moved yet.');
  expect(page({ since: null, moves: [] })).not.toContain('What moved');
});

test("GEL's request for the issues saves the day, and answers also when that fails", async () => {
  const env = fakeEnv({ DB: sqliteD1() }), later = [], was = globalThis.fetch, now = new Date().toISOString();
  const stages = [{ key: 'discovery', name: 'Discovery', means: '', needs: {} }, { key: 'validation', name: 'Validation', means: '', needs: { people: 5 } }];
  const ask = async () => { const res = await handle(new Request('https://analytics.flisk.si/api/issues'), env, { waitUntil: (p) => later.push(p) }); await Promise.all(later); return res; };
  const health = (status) => { globalThis.fetch = async (url) => (String(url).includes('site-health.json') ? new Response(JSON.stringify({ at: now, stages, sites: { 'maps.flisk.si': { repo: 'flisk-sh/maps', holds: true } } }), { status }) : new Response(JSON.stringify({ data: [] }))); };
  try {
    health(500);
    expect((await ask()).status).toBe(200);
    expect(env.DB.db.query('SELECT COUNT(*) AS n FROM stage_days').get().n).toBe(0);
    health(200);
    await ask();
    expect(env.DB.db.query('SELECT site, stage FROM stage_days').all()).toEqual([{ site: 'maps.flisk.si', stage: 'discovery' }]);
  } finally { globalThis.fetch = was; }
});
