// /stages: the stage of every product, and the chart drawn from it (docs/adr/0024 and 0025).
import { expect, test } from 'bun:test';
import { auth } from '../src/auth.js';
import { handle } from '../src/index.js';
import { names, points } from '../src/stages-chart.js';
import { comeback, finished, productStages, ranked, stageOf as stageIn, stagesOf, stagesPage, use } from '../src/stages.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const NOW = Date.parse('2026-12-28T09:30:00Z');
const at = '2026-12-28T06:00:00Z', good = { repo: 'flisk-sh/x', holds: true, why: [], held: at, lacks: [] };
// The stages as GEL publishes it.
const stages = [
  { key: 'discovery', name: 'Discovery', means: 'Not tried yet.', needs: {} },
  { key: 'validation', name: 'Validation', means: 'A few try it.', needs: { people: 5 } },
  { key: 'introduction', name: 'Introduction', means: 'It works.', needs: { people: 10, days: 8, holds: true } },
  { key: 'traction', name: 'Traction', means: 'Used every week.', needs: { week: 25, weeks: 4, holds: true } },
  { key: 'fit', name: 'Product-market fit', means: 'They finish.', needs: { finished: true, weeks: 4, holds: true } },
];
const stageOf = (...rest) => stageIn(stages, ...rest);
const days = (n) => new Date(NOW - n * 864e5).toISOString();
const u = (over) => ({ weeks: [30, 30, 30, 30, 0, 0], month: [100, 0], days: [28, 0], ...over });

test('product-market fit needs people every week, finished jobs and health', () => {
  expect(stageOf(u(), good, NOW, [2, 1, 5, 1, 0, 0])).toEqual({ stage: 'fit', chase: null, next: [] });
  expect(stageOf(u(), good, NOW, [2, 0, 5, 1, 0, 0])).toEqual({ stage: 'traction', chase: 'fit', next: ['Somebody who finished in each of 4 weeks (now 3 of 4)'] });
  expect(stageOf(u(), good, NOW)).toEqual({ stage: 'traction', chase: 'fit', next: ['A count of people who finished what they came for'] });
});

test('product-market fit can ask that people come back, now or two weeks ago', () => {
  const asks = stages.map((l) => (l.key === 'fit' ? { ...l, needs: { ...l.needs, returning: 20 } } : l)), done = [1, 1, 1, 1, 1, 1];
  const at_ = (back) => stageIn(asks, u({ back }), good, NOW, done);
  expect(at_([20, null]).stage).toBe('fit');
  expect(at_([0, 25]).stage).toBe('fit');
  expect(at_([19, 5])).toEqual({ stage: 'traction', chase: 'fit', next: ['20% of the people come back after a week or more (now 19%)'] });
  for (const none of [[null, null], undefined]) expect(at_(none).next).toEqual(['20% of the people come back after a week or more (now not known)']);
});

test('who comes back is asked for all sites at once, among those who had the time to', async () => {
  const asked = [];
  const got = await comeback(['maps.flisk.si', 'os.flisk.si', "x'; DROP"], NOW, async (q) => { asked.push(q); return [{ site: 'maps.flisk.si', n: '30', back: '7' }, { site: 'os.flisk.si', n: '0', back: '0' }, { site: 'gone.flisk.si', n: '1', back: '1' }]; });
  expect([...got]).toEqual([['maps.flisk.si', [23, 23]], ['os.flisk.si', [null, null]]]);
  expect(asked.length).toBe(2);
  expect(asked[0]).toContain("index1 IN ('maps.flisk.si', 'os.flisk.si') AND blob14 = '' AND blob19 != '' AND timestamp >= toDateTime('2026-11-30 00:00:00') AND timestamp < toDateTime('2026-12-28 00:00:00')");
  expect(asked[0]).toContain(`WHERE t0 <= ${Date.parse('2026-12-21T00:00:00Z') / 1000} GROUP BY site`);
});

test('a product hears only of the next stage', () => {
  expect(stageOf(u({ weeks: [30, 24, 30, 30, 0, 0] }), good, NOW)).toEqual({ stage: 'introduction', chase: 'traction', next: ['25 people in each of 4 weeks (now 3 of 4)'] });
  expect(stageOf(u({ weeks: [1, 0, 0, 0, 0, 0], month: [4, 0], days: [3, 0] }), good, NOW)).toEqual({ stage: 'discovery', chase: 'validation', next: ['5 people in a month (now 4)'] });
  expect(stageOf(u({ weeks: [1, 0, 0, 0, 0, 0], month: [5, 0], days: [3, 0] }), good, NOW)).toEqual({ stage: 'validation', chase: 'introduction', next: ['10 people on 8 days in a month (now 5 on 3)'] });
});

test('introduction needs 10 people on 8 days, so one busy day is not enough', () => {
  const few = { weeks: [0, 0, 0, 0, 0, 0] };
  expect(stageOf(u({ ...few, month: [10, 0], days: [8, 0] }), good, NOW).stage).toBe('introduction');
  expect(stageOf(u({ ...few, month: [500, 0], days: [1, 0] }), good, NOW)).toEqual({ stage: 'validation', chase: 'introduction', next: ['10 people on 8 days in a month (now 500 on 1)'] });
});

test('a stage falls after two weeks below its line, not at once', () => {
  const was = u({ weeks: [3, 3, 30, 30, 30, 30], month: [9, 100], days: [7, 28] });
  expect(stageOf(was, good, NOW, [0, 0, 1, 1, 1, 1]).stage).toBe('fit');
  expect(stageOf(was, good, NOW, [0, 0, 0, 1, 1, 1]).stage).toBe('traction');
  expect(stageOf(u({ weeks: [3, 3, 3, 30, 30, 30], month: [9, 9], days: [7, 7] }), good, NOW).stage).toBe('validation');
  const red = (held) => ({ ...good, holds: false, why: ['the default branch is red'], held });
  expect(stageOf(u(), red(days(13)), NOW).stage).toBe('traction');
  expect(stageOf(u(), red(days(15)), NOW)).toEqual({ stage: 'validation', chase: 'introduction', next: ['the default branch is red'] });
});

test('a product that keeps its stage only by the two weeks says what is wrong and by when it falls', () => {
  const red = { ...good, holds: false, why: ['the default branch is red'], held: days(3) };
  expect(stageOf(u(), red, NOW).falls).toEqual({ by: '2027-01-08', why: ['the default branch is red'] });
  const thin = u({ weeks: [3, 3, 30, 30, 30, 30], month: [13, 100], days: [7, 28] });
  expect(stageOf(thin, good, NOW).falls).toEqual({ by: '2027-01-11', why: ['10 people on 8 days in a month (now 13 on 7)', '25 people in each of 4 weeks (now 2 of 4)'] });
  expect(stageOf(u(), good, NOW).falls).toBe(undefined);
  expect(stageOf(null, good, NOW).falls).toBe(undefined);
  const page = stagesPage('odykyi', { at, stages, axes, products: [product('a.example', 30, 9, { falls: { by: '2027-01-08', why: ['<b>red</b>'] } })] });
  expect(page).toContain('Falls by 8 Jan 2027: &lt;b&gt;red&lt;/b&gt;');
});

test('what is not proven stays low, and says why', () => {
  expect(stageOf(null, good, NOW)).toEqual({ stage: 'discovery', chase: 'validation', next: ['Nobody counts its visitors'] });
  expect(stageOf(u(), { ...good, holds: null, held: null }, NOW)).toEqual({ stage: 'validation', chase: 'introduction', next: ['Not known if it holds up'] });
});

test('the lines are those of the file, and a file without stages gives none', () => {
  const moved = stages.map((l) => (l.key === 'validation' ? { ...l, needs: { people: 50 } } : l));
  expect(stageIn(moved, u({ month: [40, 0] }), good, NOW)).toMatchObject({ stage: 'discovery', next: ['50 people in a month (now 40)'] });
  expect(stagesOf({ stages })).toBe(stages);
  for (const bad of [undefined, [], [stages[0]], [stages[0], { ...stages[1], needs: { people: '5' } }], [stages[0], { ...stages[3], needs: { week: 25, weeks: 9 } }], [stages[0], { ...stages[4], needs: { finished: true } }], [stages[0], { ...stages[1], key: '"><b>' }]]) expect(() => stagesOf({ stages: bad })).toThrow('no stages');
});

test('six weeks, two months and their days are asked for all sites at once, up to midnight', async () => {
  const asked = [];
  const got = await use(['maps.flisk.si', 'flisk-sh.github', "x'; DROP"], NOW, async (q) => { asked.push(q); return [{ site: 'maps.flisk.si', v: '12' }, { site: 'gone.flisk.si', v: '9' }]; });
  expect(asked.length).toBe(10);
  expect(asked.every((q) => q.includes("index1 IN ('maps.flisk.si')") && q.includes("blob14 = ''"))).toBe(true);
  expect(asked[0]).toContain("timestamp >= toDateTime('2026-12-21 00:00:00') AND timestamp < toDateTime('2026-12-28 00:00:00')");
  expect(asked.some((q) => q.includes("timestamp >= toDateTime('2026-11-14 00:00:00') AND timestamp < toDateTime('2026-12-14 00:00:00')"))).toBe(true);
  expect([...got]).toEqual([['maps.flisk.si', { weeks: [12, 12, 12, 12, 12, 12], month: [12, 12], days: [12, 12] }]]);
});

test('who finished is counted by the links and buttons a product names, and nothing else gets into the query', async () => {
  const asked = [], sites = {
    'ranker.flisk.si': { finished: { event: [], click: ['github.com/*'] } },
    'flisk.sh': { finished: { event: ['copy_*', "x' OR 1=1"], click: ['a%'] } },
    'maps.flisk.si': { finished: { event: ["'"], click: 'github.com/*' } }, 'os.flisk.si': {},
  };
  const got = await finished([...Object.keys(sites), 'mine.example'], sites, NOW, async (q) => { asked.push(q); return [{ site: 'ranker.flisk.si', v: '4' }]; });
  expect([...got]).toEqual([['ranker.flisk.si', [4, 4, 4, 4, 4, 4]], ['flisk.sh', [0, 0, 0, 0, 0, 0]]]);
  expect(asked.length).toBe(6);
  expect(asked[0]).toContain("((index1 = 'ranker.flisk.si' AND ((blob14 = 'click' AND (blob15 LIKE 'github.com/%')))) OR (index1 = 'flisk.sh' AND ((blob14 = 'event' AND (blob15 LIKE 'copy_%')))))");
  expect(asked[0]).toContain("WHERE index1 IN ('ranker.flisk.si', 'flisk.sh') AND timestamp >= toDateTime('2026-12-21 00:00:00')");
  expect(asked.join()).not.toContain('1=1');
  expect(await finished(['os.flisk.si'], sites, NOW, () => { throw new Error('nothing to ask'); })).toEqual(new Map());
});

test('finished can be a page of the site itself, and only a pageview of it counts', async () => {
  const asked = [], sites = { 'games.flisk.si': { finished: { event: [], click: [], page: ['/play/*', '/@*', '/', "/x' OR 1=1", 'play/*'] } } };
  await finished(['games.flisk.si'], sites, NOW, async (q) => { asked.push(q); return []; });
  expect(asked[0]).toContain("(index1 = 'games.flisk.si' AND ((blob14 = '' AND (blob1 LIKE '/play/%' OR blob1 LIKE '/@%'))))");
  expect(asked.join()).not.toContain('1=1');
});

const file = { at, stages, sites: { 'maps.flisk.si': good, 'ship.flisk.si': { ...good, lacks: ['og:image'] }, 'os.flisk.si': { ...good, holds: false, why: ['<b>red</b>'], held: null } } };
const read = (body, status = 200) => productStages(fakeEnv(), ['maps.flisk.si', 'os.flisk.si', 'mine.example'], { now: NOW, cache: null, fetchImpl: async () => new Response(JSON.stringify(body), { status }), sql: async (q) => [{ site: 'maps.flisk.si', v: 30 }, { site: 'os.flisk.si', v: 40 }] });

test('the list has every live product, best first, and only the ones GEL names', async () => {
  const data = await read(file);
  expect(data.products.map((r) => [r.site, r.stage, r.chase, r.people])).toEqual([['maps.flisk.si', 'traction', 'fit', 30], ['os.flisk.si', 'validation', 'introduction', 40], ['ship.flisk.si', 'discovery', 'validation', null]]);
  const page = stagesPage('odykyi', data);
  expect(page).toContain('Chases product-market fit. Still missing');
  expect(page).toContain('<tr id="maps.flisk.si">');
  expect(page).toContain('GEL will add: og:image');
  expect(page).toContain('&lt;b&gt;red');
  expect(page).not.toContain('<b>red');
});

test('a product in validation shows until when it is tried, and asks after that day', async () => {
  const with_ = async (ends) => read({ at, stages, sites: { 'os.flisk.si': { ...file.sites['os.flisk.si'], ends }, 'maps.flisk.si': { ...good, ends } } });
  const page = async (ends) => stagesPage('odykyi', await with_(ends));
  expect((await with_('2027-02-26')).products.map((r) => [r.site, r.ends, r.over])).toEqual([['maps.flisk.si', null, false], ['os.flisk.si', '2027-02-26', false]]);
  expect(await page('2027-02-26')).toContain('Try until 26 Feb 2027');
  expect((await with_('2026-12-28')).products[1].over).toBe(false);
  expect(await page('2026-12-27')).toContain('The try is over: keep it or retire it?');
  for (const none of [undefined, '<b>', null]) expect(await page(none)).not.toContain('Try until');
});

test('the page says what finished is and how many did', async () => {
  const data = await read({ at, stages, sites: { 'maps.flisk.si': { ...good, finished: { what: 'Found a <place>', event: ['route'], click: [] } } } });
  expect(data.products[0]).toMatchObject({ stage: 'fit', chase: null, finished: [30, 30, 30, 30] });
  const page = stagesPage('odykyi', data);
  expect(page).toContain('30 finished');
  expect(page).toContain('Finished: Found a &lt;place&gt;');
});

test('when who comes back cannot be counted, the other numbers still show', async () => {
  const sql = async (q) => { if (q.includes(' AS back')) throw new Error('no such query'); return [{ site: 'maps.flisk.si', v: 30 }]; };
  const data = await productStages(fakeEnv(), ['maps.flisk.si'], { now: NOW, cache: null, fetchImpl: async () => new Response(JSON.stringify(file)), sql });
  expect(data.products.find((p) => p.site === 'maps.flisk.si')).toMatchObject({ people: 30, returning: null });
});

test('a site behind a bot check holds up when people were on it this week', async () => {
  const hidden = { ...good, holds: null, held: null, behind: true };
  const data = await read({ at, stages, sites: { 'maps.flisk.si': hidden, 'ship.flisk.si': hidden, 'os.flisk.si': { ...hidden, behind: undefined } } });
  expect(Object.fromEntries(data.products.map((r) => [r.site, r.holds]))).toEqual({ 'maps.flisk.si': true, 'os.flisk.si': false, 'ship.flisk.si': false });
});

test('an old or missing file gives no stages instead of wrong ones', async () => {
  await expect(read({ ...file, at: days(3) })).rejects.toThrow('is from');
  await expect(read({}, 404)).rejects.toThrow('answered 404');
  expect(stagesPage('odykyi', null)).toContain('Could not load the stages');
});

const product = (site, people, d, over) => ({ site, repo: 'flisk-sh/x', stage: 'introduction', chase: 'traction', next: ['more'], people, days: d, weeks: [1, 1, 1, 1], finished: null, what: '', holds: true, ends: null, over: false, lacks: [], ...over });
const axes = { x: { field: 'people', label: 'People in 30 days', scale: 'log' }, y: { field: 'days', label: 'Days with a visitor, of 30', scale: 'linear' } };

test('the chart has one point per counted product, where its numbers put it', () => {
  const products = [product('a.example', 300, 30), product('b.example', 10, 8), product('c.example', 10, 8), product('d.example', 0, 0), product('e.example', null, null)];
  const { dots, x, y } = points({ products });
  expect(dots.map((d) => d.p.site)).toEqual(['a.example', 'b.example', 'c.example', 'd.example']);
  expect([dots[1].x, dots[1].y]).toEqual([x(10), y(8)]);
  expect([dots[2].x - dots[1].x, dots[2].y]).toEqual([14, y(8)]); // the same numbers: side by side, none hidden
  expect(dots[0].x > dots[1].x && dots[0].y < dots[1].y).toBe(true);
  const page = stagesPage('odykyi', { at, stages, axes, products });
  expect(page.match(/<a href="#[a-d]\.example" aria-label/g).length).toBe(4);
  expect(page).toContain('a.example: Introduction. 300 people on 30 days. Chases traction: more.');
  expect(page).toContain('1 product is not on the chart');
});

test('a name on the chart covers no other name and no point', () => {
  const { dots } = points({ products: Array.from({ length: 40 }, (_, i) => product(`product-${i}.example`, 5 + (i % 9), 5 + (i % 7))) });
  const boxes = names(dots).map((l) => { const w = l.p.site.length * 6.8, from = l.side === 'start' ? l.x : l.side === 'end' ? l.x - w : l.x - w / 2; return [from, l.y - 9, from + w, l.y + 3]; });
  const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  expect(boxes.length).toBeGreaterThan(3);
  boxes.forEach((a, i) => { expect(boxes.some((b, j) => j !== i && over(a, b))).toBe(false); expect(dots.some((d) => over(a, [d.x - 6, d.y - 6, d.x + 6, d.y + 6]))).toBe(false); });
});

test('a product that does not hold up is an empty circle, and its reason cannot become markup', () => {
  const page = stagesPage('odykyi', { at, stages, axes, products: [product('a.example', 30, 9, { holds: false, next: ['<b>red</b>'] })] });
  expect(page).toContain('It does not hold up.');
  expect(page).toMatch(/<circle [^>]*fill="none" stroke="#c9ced6"/);
  expect(page).not.toContain('<b>red');
});

test('a rank goes by stage, then people, then days, and only for who counts', () => {
  const list = [product('e.example', null, null, { stage: 'discovery' }), product('d.example', 900, 30, { stage: 'validation' }), product('c.example', 10, 9), product('b.example', 10, 9), product('a.example', 10, 12)];
  const products = ranked(list, (key) => stages.findIndex((l) => l.key === key));
  expect(products.map((p) => [p.site, p.rank])).toEqual([['a.example', 1], ['b.example', 2], ['c.example', 2], ['d.example', 4], ['e.example', null]]);
  const page = stagesPage('odykyi', { at, stages, axes, products });
  expect(page.match(/title="Rank \d+"/g)).toEqual(['title="Rank 1"', 'title="Rank 2"', 'title="Rank 2"', 'title="Rank 4"']);
});

test("only Flisk's own people see the page and get the data", async () => {
  const env = fakeEnv({ DB: sqliteD1(), OPEN_SIGN_IN: '1' });
  const as = async (login, path = '/stages') => handle(new Request(`https://analytics.flisk.si${path}`, { headers: login ? { cookie: (await auth.cookie(env, { login, id: 1 })).split(';')[0] } : {} }), env);
  const was = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes('site-health.json') ? new Response(JSON.stringify({ ...file, at: new Date().toISOString() })) : new Response(JSON.stringify({ data: [] })));
  try {
    const own = await as('odykyi');
    expect(own.status).toBe(200);
    expect(await own.text()).toContain('os.flisk.si');
    for (const login of ['ada', undefined]) expect(await (await as(login)).text()).not.toContain('os.flisk.si');
    expect((await as('ada')).status).toBe(404);
    expect((await as('odykyi', '/levels')).headers.get('location')).toBe('/stages');
    const api = await as('odykyi', '/api/stages');
    expect(Object.keys(await api.json())).toEqual(['at', 'stages', 'axes', 'products', 'since', 'moves']);
    expect((await as('ada', '/api/stages')).status).toBe(403);
    expect((await as(undefined, '/api/stages')).status).toBe(401);
  } finally { globalThis.fetch = was; }
});
