// Topics from Search, Maps and Library (src/topics.js, docs/adr/0015), and the whole way of a visit to the public list.
import { Database } from 'bun:sqlite';
import { beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { cleanTopics, publicTopics, TOPICS } from '../src/topics.js';
import { trends } from '../src/trends.js';
import { beacon, fakeCache, fakeEnv, sqliteD1 } from './helpers.js';
import { trackerSrc } from './tracker-src.js';

const SEARCH = 'search.flisk.si', MAPS = 'maps.flisk.si', LIBRARY = 'library.flisk.si', GAMES = 'games.flisk.si';
const NOON = Date.parse('2026-12-26T12:00:00Z'), DAY = 864e5;
beforeEach(() => resetSitesCache());
const app = (over = {}) => fakeEnv({ DB: sqliteD1(Object.fromEntries([SEARCH, MAPS, LIBRARY, GAMES].map((s) => [s, 'odykyi']))), DAILY_CAP: '30000', ...over });
const send = (env, site, body, { who = 1, now = NOON, headers = {} } = {}) => handleBeacon(beacon({ d: site, ...body }, { origin: `https://${site}`, 'cf-connecting-ip': `203.0.113.${who}`, ...headers }), env, now);
const leave = (env, site, k, o) => send(env, site, { e: 'scroll', p: '/', v: 'desktop', m: 0.5, f: -1, k }, o);
const people = (env) => env.DB.db.query('SELECT * FROM topic_people').all();
const five = async (env, site, k, o = {}) => { for (let who = 1; who <= 5; who++) await leave(env, site, k, { who, ...o }); };

test('only a word of our list gets in, and only from its own site', async () => {
  expect(cleanTopics(SEARCH, ['space', 'space', 'my private words', 'museum', 7, null, { a: 1 }])).toEqual(['space']);
  expect(cleanTopics(MAPS, ['museum', 'space'])).toEqual(['museum']);
  for (const [site, k] of [['chat.flisk.si', ['space']], [SEARCH, 'space'], [SEARCH, undefined], ['store-check', ['space']], [SEARCH, ['__proto__', 'constructor']]]) expect(cleanTopics(site, k)).toEqual([]);
  expect(cleanTopics(MAPS, [...TOPICS.get(MAPS)])).toHaveLength(5);
  const env = app();
  await leave(env, SEARCH, ['jane doe cancer', 'space']);
  expect(people(env).map((r) => r.topic)).toEqual(['space']);
  expect(JSON.stringify([env.points, env.DB.db.query('SELECT * FROM scrolls').all(), people(env)])).not.toContain('jane');
});

test('no word is about a person, their body, belief or money', () => {
  const all = [...TOPICS.values()].flatMap((s) => [...s]);
  expect(all.filter((t) => /health|doctor|hospital|pharmac|clinic|church|mosque|worship|relig|school|bar|pub|casino|politic|sex|drug|money|bank|weapon|war/.test(t))).toEqual([]);
});

test('a topic has nothing beside it that points at somebody, and two topics of one person cannot be joined', async () => {
  const env = app();
  await leave(env, MAPS, ['cafe', 'museum']);
  await leave(env, MAPS, ['cafe']);
  await leave(env, MAPS, ['cafe'], { now: NOON + DAY });
  const rows = people(env);
  expect(Object.keys(rows[0]).sort()).toEqual(['day', 'person', 'site', 'topic']);
  expect(rows).toHaveLength(3); // the same person and topic on one day is one row
  expect(new Set(rows.map((r) => r.person)).size).toBe(3);
  expect(env.points).toEqual([]); // nothing went to Analytics Engine
});

test('nothing from people who asked to be left alone, robots, rented servers or another site', async () => {
  const env = app();
  for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }, { 'user-agent': 'Googlebot/2.1' }, { 'user-agent': 'curl/8' }, { origin: 'https://evil.example' }]) await leave(env, SEARCH, ['space'], { headers });
  const rented = beacon({ d: SEARCH, e: 'scroll', p: '/', v: 'desktop', m: 0.5, k: ['space'] }, { origin: `https://${SEARCH}` });
  Object.defineProperty(rented, 'cf', { value: { asn: 16509 } });
  await handleBeacon(rented, env, NOON);
  expect(people(env)).toEqual([]);
});

test('five different people on one day, not five visits and not five days', async () => {
  const env = app(), items = async (now = NOON) => (await publicTopics(env, { min: 5, days: 7, now })).items;
  for (let d = 0; d < 7; d++) await leave(env, SEARCH, ['space'], { now: NOON - d * DAY });
  for (let i = 0; i < 9; i++) await leave(env, SEARCH, ['music'], { who: 9 });
  for (let who = 1; who <= 4; who++) await leave(env, SEARCH, ['food'], { who });
  expect(await items()).toEqual([]);
  await leave(env, SEARCH, ['food'], { who: 5 });
  expect(await items()).toEqual([{ site: SEARCH, kind: 'topic', id: 'food', people: 5 }]);
});

test('when a day is over its codes go, and a small count leaves nothing', async () => {
  const env = app(), read = (now) => publicTopics(env, { min: 5, days: 7, now });
  await five(env, SEARCH, ['space']);
  await leave(env, SEARCH, ['music']);
  await read(NOON + DAY);
  expect(people(env)).toEqual([]);
  expect(env.DB.db.query('SELECT * FROM topic_days').all()).toEqual([{ day: '2026-12-26', site: SEARCH, topic: 'space', people: 5 }]);
  expect((await read(NOON + 6 * DAY)).items).toHaveLength(1);
  expect((await read(NOON + 7 * DAY)).items).toEqual([]); // older than the week, still in the chart
  expect((await read(NOON + 7 * DAY)).byDay).toHaveLength(1);
  await read(NOON + 91 * DAY);
  expect(env.DB.db.query('SELECT * FROM topic_days').all()).toEqual([]);
});

test('the daily cap of the database holds for topics', async () => {
  const env = app({ CLICKS_PER_DAY: '3' });
  for (let who = 1; who <= 6; who++) await leave(env, SEARCH, ['space'], { who });
  expect(people(env).length).toBeLessThanOrEqual(2);
});

// The tracker in a page that has a topic: which messages go out.
function page(topic, nav = {}) {
  const on = {}, sent = [], html = { topic };
  const document = { currentScript: { getAttribute: (k) => (k === 'data-domain' ? SEARCH : null) }, documentElement: { getAttribute: (k) => (k === 'data-flisk-topic' ? html.topic : null), scrollWidth: 1280, scrollHeight: 4000 }, referrer: '', visibilityState: 'visible', addEventListener() {} };
  const g = { document, navigator: { userAgent: 'Chrome', sendBeacon: (_u, b) => sent.push(JSON.parse(b)), ...nav }, location: { pathname: '/', search: '?q=my+private+words', host: SEARCH, hash: '' }, history: { pushState() {} }, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener: (k, f) => { (on[k] ||= []).push(f); }, innerWidth: 1280, innerHeight: 800, scrollY: 0, performance: { getEntriesByType: () => [{ type: 'navigate' }] }, URL, URLSearchParams, setTimeout: (f) => f() };
  new Function(...Object.keys(g), trackerSrc)(...Object.values(g));
  return { sent, html, leave: () => (on.pagehide ?? []).forEach((f) => f()) };
}

test('the topic goes out in the message that goes out anyway, once, and never with Do Not Track', () => {
  const p = page('space');
  p.leave(); p.leave();
  expect(p.sent.map((m) => [m.e, m.k])).toEqual([[undefined, undefined], ['scroll', ['space']]]);
  p.html.topic = 'space music'; // somebody comes back to the tab and opens something else
  p.leave();
  expect(p.sent.at(-1).k).toEqual(['music']);
  expect(p.sent).toHaveLength(3);
  expect(JSON.stringify(p.sent)).not.toContain('private');
  for (const nav of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) { const q = page('space', nav); q.leave(); expect(q.sent.filter((m) => m.k)).toEqual([]); }
  const plain = page(null);
  plain.leave();
  expect('k' in plain.sent.at(-1)).toBe(false);
});

// The records as Analytics Engine keeps them, in SQLite: only the names of the date functions differ.
function engine(points) {
  const db = new Database(':memory:'), cols = [...Array.from({ length: 20 }, (_, i) => `blob${i + 1}`), 'double1', 'double2'];
  db.exec(`CREATE TABLE flisk_analytics (timestamp TEXT, index1, ${cols.join(', ')})`);
  for (const p of points) db.query(`INSERT INTO flisk_analytics VALUES (${Array(cols.length + 2).fill('?').join(',')})`).run('2026-12-26 12:00:00', p.indexes[0], ...p.blobs, p.doubles[0], p.doubles[1] ?? 0);
  return async (q) => db.query(q.replaceAll("toStartOfInterval(timestamp, INTERVAL '1' DAY)", 'date(timestamp)').replaceAll("toStartOfInterval(timestamp, INTERVAL '1' HOUR)", "strftime('%Y-%m-%d %H:00:00', timestamp)").replaceAll(/ AND timestamp >= NOW\(\) - INTERVAL '\d+' DAY/g, '').replaceAll('CEIL(COUNT(DISTINCT blob8) /', 'CEIL(COUNT(DISTINCT blob8) * 1.0 /')).all();
}

test('the whole way: five people open one game and one topic on each site, and the public list has them', async () => {
  const env = app();
  for (let who = 1; who <= 5; who++) await send(env, GAMES, { p: '/play/koi-pond', r: '' }, { who });
  for (let who = 1; who <= 4; who++) await send(env, GAMES, { p: '/play/quiet-one', r: '' }, { who });
  await five(env, SEARCH, ['space']); await five(env, MAPS, ['museum']); await five(env, LIBRARY, ['animals']);
  await leave(env, LIBRARY, ['music']);
  const list = await trends(env, { sql: engine(env.points), cache: fakeCache(), now: NOON });
  // flisk-sh/trends reads the same file in its own test (test/feed.json there), so both ends hold the same shape.
  const feed = JSON.parse(readFileSync(new URL('feed.json', import.meta.url), 'utf8'));
  expect(list).toEqual(feed);
  expect(feed.items.map((i) => `${i.site} ${i.id} ${i.people}`).sort()).toEqual([`${GAMES} koi-pond 5`, `${LIBRARY} animals 5`, `${MAPS} museum 5`, `${SEARCH} space 5`]);
  expect(JSON.stringify(list)).not.toMatch(/quiet-one|music/);
});
