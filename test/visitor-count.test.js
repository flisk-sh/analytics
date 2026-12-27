import { Database } from 'bun:sqlite';
import { beforeEach, expect, test } from 'bun:test';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { notFlood, runSql, sitesOverview, siteStats, visitorsSql } from '../src/stats.js';
import { beacon, fakeCache, fakeEnv } from './helpers.js';
import { trackerSrc } from './tracker-src.js';

beforeEach(() => resetSitesCache());

test('the sites list and the site view count visitors with the same query, over the same pageview window', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return []; };
  await siteStats({}, 'flisk.sh', '30d', ['sources', 'visitorlangs'], { sql, cache: fakeCache() });
  await sitesOverview({}, ['flisk.sh'], { sql, cache: fakeCache() });
  for (const q of seen) expect(q).not.toContain('${');
  const now = "timestamp > NOW() - INTERVAL '30' DAY";
  expect(seen).toContain(visitorsSql(`FROM flisk_analytics WHERE index1 = 'flisk.sh' AND blob14 = '' AND ${now}`));
  expect(seen).toContain(visitorsSql(`FROM flisk_analytics WHERE index1 IN ('flisk.sh') AND blob14 = '' AND ${now}`, { site: 'index1' }));
});

// The query itself, run on SQLite: only the names of two functions differ from Analytics Engine.
function count(visits, by) {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE flisk_analytics (timestamp TEXT, blob4, blob5, blob6, blob7, blob8, blob12, blob16, blob19)');
  for (const v of visits) db.query('INSERT INTO flisk_analytics VALUES (?,?,?,?,?,?,?,?,?)').run(v.day, 'Poland', v.browser || 'Firefox', 'Windows', 'Desktop', v.hash, 'Warsaw', v.lang || 'pl', v.net ?? 'AS208172 Warsaw');
  const q = visitorsSql('FROM flisk_analytics WHERE 1 = 1', by).replaceAll("toStartOfInterval(timestamp, INTERVAL '1' DAY)", 'date(timestamp)').replace('CEIL(COUNT(DISTINCT blob8) /', 'CEIL(COUNT(DISTINCT blob8) * 1.0 /');
  return db.query(q).all();
}
test('one person on two days is one visitor, in the total and in the languages', () => {
  const visits = [{ day: '2026-12-24', hash: 'a' }, { day: '2026-12-25', hash: 'b' }];
  expect(count(visits)).toEqual([{ v: 1 }]);
  expect(count(visits, { k: 'blob16' })).toEqual([{ k: 'pl', v: 1 }]);
});
test('different people stay different: many on one network, another browser, two languages of one person', () => {
  const crowd = ['2026-12-24', '2026-12-25'].flatMap((day) => Array.from({ length: 50 }, (_, i) => ({ day, hash: `${day}-${i}` })));
  expect(count(crowd)).toEqual([{ v: 50 }]);
  expect(count([{ day: '2026-12-24', hash: 'a' }, { day: '2026-12-25', hash: 'b', browser: 'Chrome' }])).toEqual([{ v: 2 }]);
  expect(count([{ day: '2026-12-24', hash: 'a' }, { day: '2026-12-24', hash: 'a', lang: 'en' }])).toEqual([{ v: 1 }]);
});
test('visits without a network name are not put together', () => {
  expect(count([{ day: '2026-12-20', hash: 'a', net: '' }, { day: '2026-12-21', hash: 'b', net: '' }])).toEqual([{ v: 2 }]);
});

test('scripts dressed as browsers and hosting networks are not counted', async () => {
  const env = fakeEnv();
  const send = (headers, asn) => {
    const req = beacon({ d: 'flisk.sh', p: '/' }, headers);
    if (asn) Object.defineProperty(req, 'cf', { value: { asn } });
    return handleBeacon(req, env);
  };
  await send({ 'accept-language': '' });
  await send({ 'user-agent': 'okhttp/4.12' });
  await send({}, 16509);
  expect(env.points).toHaveLength(0);
  await send({}, 3320); // a home provider
  expect(env.points).toHaveLength(1);
});

test('a.js: #flisk-ignore stops counting this browser until #flisk-count, with no cookie', async () => {
  const src = trackerSrc;
  const localStorage = {};
  const run = (hash) => {
    let sent = 0;
    const script = { getAttribute: (k) => (k === 'data-domain' ? 'x.flisk.si' : null) };
    const g = { document: { currentScript: script, documentElement: { getAttribute: () => null }, referrer: '', visibilityState: 'visible', addEventListener() {} }, navigator: { userAgent: 'Chrome', sendBeacon: () => { sent++; return true; } }, location: { pathname: '/', search: '', hash }, history: {}, localStorage, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener() {}, URLSearchParams, setTimeout, alert() {}, JSON, String, Math, RegExp };
    new Function(...Object.keys(g), src)(...Object.values(g));
    return sent;
  };
  expect(run('')).toBe(1);
  expect(run('#flisk-ignore')).toBe(0);
  expect(run('')).toBe(0);
  expect(run('#flisk-count')).toBe(1);
  expect(run('')).toBe(1);
});

test('the bot flood on tools.flisk.si is left out; a link, a phone, another hour and another site are kept', async () => {
  let sent = '';
  await runSql(fakeEnv(), "SELECT 1 FROM flisk_analytics WHERE index1 = 'tools.flisk.si'", async (_, init) => { sent = init.body; return Response.json({ data: [] }); });
  const cond = notFlood("'tools.flisk.si'");
  expect(sent).toContain(cond);
  // A flood from one system leaves out that system only.
  expect(cond).toContain("blob6 = 'Linux' AND timestamp >= toDateTime('2026-12-21 13:00:00')");
  expect(notFlood("'flisk.sh'")).toBe('');
  const db = new Database(':memory:');
  const flood = ['tools.flisk.si', 'Direct / None', 'Windows', 'Desktop', '2026-12-02 02:10:00'], from = flood.slice(0, 2);
  const kept = [['ranker.flisk.si', ...flood.slice(1)], [flood[0], 'GitHub', ...flood.slice(2)], [...from, 'Android', 'Mobile', flood[4]], [...flood.slice(0, 4), '2026-12-02 09:00:00'], [...from, 'Windows', 'Desktop', '2026-12-22 10:00:00']];
  db.exec('CREATE TABLE v (index1, blob2, blob6, blob7, timestamp)');
  for (const r of [flood, [...flood.slice(0, 4), '2026-12-04 05:00:00'], [...from, 'Linux', 'Desktop', '2026-12-22 10:00:00'], ...kept]) db.query('INSERT INTO v VALUES (?,?,?,?,?)').run(...r);
  expect(db.query(`SELECT * FROM v WHERE 1 = 1${cond.replace(/toDateTime\(('[^']+')\)/g, '$1')}`).values()).toEqual(kept);
});
