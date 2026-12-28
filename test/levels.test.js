// /levels: gold, silver or experiment for every product (docs/adr/0024).
import { expect, test } from 'bun:test';
import { auth } from '../src/auth.js';
import { handle } from '../src/index.js';
import { finished, levelOf, levels, levelsPage, use } from '../src/levels.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const NOW = Date.parse('2026-12-28T09:30:00Z');
const at = '2026-12-28T06:00:00Z', good = { repo: 'flisk-sh/x', holds: true, why: [], held: at, lacks: [] };
const days = (n) => new Date(NOW - n * 864e5).toISOString();
const u = (over) => ({ weeks: [30, 30, 30, 30, 0, 0], month: [100, 0], days: [28, 0], ...over });

test('gold needs people every week, finished jobs and health', () => {
  expect(levelOf(u(), good, NOW, [2, 1, 5, 1, 0, 0])).toEqual({ level: 'gold', next: [] });
  expect(levelOf(u(), good, NOW, [2, 0, 5, 1, 0, 0])).toEqual({ level: 'silver', near: true, next: ['Somebody who finished in each of 4 weeks (now 3 of 4)'] });
  expect(levelOf(u(), good, NOW)).toEqual({ level: 'silver', near: true, next: ['A count of people who finished what they came for'] });
  expect(levelOf(u({ weeks: [30, 24, 30, 30, 0, 0] }), good, NOW)).toMatchObject({ level: 'silver', near: false, next: ['25 people in each of 4 weeks (now 3 of 4)', 'A count of people who finished what they came for'] });
});

test('silver needs 10 people on 8 days, so one busy day is not enough', () => {
  const few = { weeks: [0, 0, 0, 0, 0, 0] };
  expect(levelOf(u({ ...few, month: [10, 0], days: [8, 0] }), good, NOW).level).toBe('silver');
  expect(levelOf(u({ ...few, month: [500, 0], days: [1, 0] }), good, NOW)).toEqual({ level: 'experiment', next: ['10 people on 8 days in a month (now 500 on 1)'] });
});

test('a level falls after two weeks below its line, not at once', () => {
  const was = u({ weeks: [3, 3, 30, 30, 30, 30], month: [9, 100], days: [7, 28] });
  expect(levelOf(was, good, NOW, [0, 0, 1, 1, 1, 1]).level).toBe('gold');
  expect(levelOf(was, good, NOW, [0, 0, 0, 1, 1, 1]).level).toBe('silver');
  expect(levelOf(u({ weeks: [3, 3, 3, 30, 30, 30], month: [9, 9], days: [7, 7] }), good, NOW).level).toBe('experiment');
  const red = (held) => ({ ...good, holds: false, why: ['the default branch is red'], held });
  expect(levelOf(u(), red(days(13)), NOW).level).toBe('silver');
  expect(levelOf(u(), red(days(15)), NOW)).toEqual({ level: 'experiment', next: ['the default branch is red'] });
});

test('what is not proven is an experiment', () => {
  expect(levelOf(null, good, NOW)).toEqual({ level: 'experiment', next: ['Nobody counts its visitors'] });
  expect(levelOf(u(), { ...good, holds: null, held: null }, NOW)).toEqual({ level: 'experiment', next: ['Not known if it holds up'] });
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

const file = { at, sites: { 'maps.flisk.si': good, 'ship.flisk.si': { ...good, lacks: ['og:image'] }, 'os.flisk.si': { ...good, holds: false, why: ['<b>red</b>'], held: null } } };
const read = (body, status = 200) => levels(fakeEnv(), ['maps.flisk.si', 'os.flisk.si', 'mine.example'], { now: NOW, cache: null, fetchImpl: async () => new Response(JSON.stringify(body), { status }), sql: async (q) => [{ site: 'maps.flisk.si', v: 30 }, { site: 'os.flisk.si', v: 40 }] });

test('the list has every live product, best first, and only the ones GEL names', async () => {
  const data = await read(file);
  expect(data.rows.map((r) => [r.site, r.level, r.month])).toEqual([['maps.flisk.si', 'silver', 30], ['os.flisk.si', 'experiment', 40], ['ship.flisk.si', 'experiment', null]]);
  const page = levelsPage('odykyi', data);
  expect(page).toContain('Near gold');
  expect(page).toContain('GEL will add: og:image');
  expect(page).toContain('&lt;b&gt;red');
  expect(page).not.toContain('<b>red');
});

test('an experiment shows until when it is tried, and asks after that day', async () => {
  const with_ = async (ends) => read({ at, sites: { 'os.flisk.si': { ...file.sites['os.flisk.si'], ends }, 'maps.flisk.si': { ...good, ends } } });
  const page = async (ends) => levelsPage('odykyi', await with_(ends));
  expect((await with_('2027-02-26')).rows.map((r) => [r.site, r.ends, r.over])).toEqual([['maps.flisk.si', null, false], ['os.flisk.si', '2027-02-26', false]]);
  expect(await page('2027-02-26')).toContain('Try until 26 Feb 2027');
  expect((await with_('2026-12-28')).rows[1].over).toBe(false);
  expect(await page('2026-12-27')).toContain('The try is over: keep it or retire it?');
  for (const none of [undefined, '<b>', null]) expect(await page(none)).not.toContain('Try until');
});

test('the page says what finished is and how many did', async () => {
  const data = await read({ at, sites: { 'maps.flisk.si': { ...good, finished: { what: 'Found a <place>', event: ['route'], click: [] } } } });
  expect(data.rows[0]).toMatchObject({ level: 'gold', done: 30 });
  const page = levelsPage('odykyi', data);
  expect(page).toContain('30 finished');
  expect(page).toContain('Finished: Found a &lt;place&gt;');
});

test('an old or missing file gives no levels instead of wrong ones', async () => {
  await expect(read({ ...file, at: days(3) })).rejects.toThrow('is from');
  await expect(read({}, 404)).rejects.toThrow('answered 404');
  expect(levelsPage('odykyi', null)).toContain('Could not load the levels');
});

test("only Flisk's own people see the page", async () => {
  const env = fakeEnv({ DB: sqliteD1(), OPEN_SIGN_IN: '1' });
  const as = async (login) => handle(new Request('https://analytics.flisk.si/levels', { headers: login ? { cookie: (await auth.cookie(env, { login, id: 1 })).split(';')[0] } : {} }), env);
  const was = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes('site-health.json') ? new Response(JSON.stringify({ ...file, at: new Date().toISOString() })) : new Response(JSON.stringify({ data: [] })));
  try {
    const own = await as('odykyi');
    expect(own.status).toBe(200);
    expect(await own.text()).toContain('os.flisk.si');
    for (const login of ['ada', undefined]) expect(await (await as(login)).text()).not.toContain('os.flisk.si');
    expect((await as('ada')).status).toBe(404);
  } finally { globalThis.fetch = was; }
});
