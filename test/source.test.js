// The way in is counted once, and what we do not know is called Unknown (docs/adr/0019).
import { beforeEach, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { classifySource, handleBeacon, referrerPage, resetSitesCache } from '../src/ingest.js';
import { groupVisitors } from '../src/visitors.js';
import { insights } from '../src/insights.js';
import { DATASET, NOT_PROXY, isProxyBrowser, searchVisits, siteLogs, siteStats } from '../src/stats.js';
import { beacon, fakeCache, fakeEnv, sqliteD1 } from './helpers.js';
import { read } from './tracker-src.js';

beforeEach(() => resetSitesCache());

test('a second page is "Same site", a page with no referrer stays unknown', async () => {
  const env = fakeEnv();
  for (const r of ['https://news.ycombinator.com/', 'https://flisk.sh/', '', 'https://docs.flisk.sh/x']) await handleBeacon(beacon({ d: 'flisk.sh', p: '/', r }), env);
  expect(env.points.map((p) => p.blobs.slice(1, 3))).toEqual([['Hacker News', 'Social'], ['Same site', 'Same site'], ['Direct / None', 'Direct'], ['Same site', 'Same site']]);
  expect(env.points.map((p) => p.blobs[19])).toEqual(['news.ycombinator.com', '', '', '']);
});

test('another tracked site is a source, also when it is a subdomain', async () => {
  const env = fakeEnv();
  env.sites.set('flisk.si', 'odykyi');
  await handleBeacon(beacon({ d: 'flisk.si', p: '/', r: 'https://chat.flisk.si/c/1?q=secret' }, { origin: 'https://flisk.si' }), env);
  expect(env.points[0].blobs.slice(1, 3)).toEqual(['chat.flisk.si', 'Referral']);
  expect(env.points[0].blobs[19]).toBe('chat.flisk.si/c/1');
  expect(referrerPage('https://chat.flisk.si/', 'flisk.si')).toBe('');
  // A page of chat that counts for flisk.si too, and a subdomain that somebody else added: neither is another site.
  await handleBeacon(beacon({ d: 'flisk.si', p: '/b', r: 'https://chat.flisk.si' }, { origin: 'https://chat.flisk.si' }), env);
  env.sites.set('ada.flisk.si', 'ada');
  resetSitesCache();
  await handleBeacon(beacon({ d: 'flisk.si', p: '/', r: 'https://ada.flisk.si/' }, { origin: 'https://flisk.si' }), env);
  expect(env.points.slice(1).map((p) => p.blobs[1])).toEqual(['Same site', 'Same site']);
});

test('a tag wins over the same site, and with no medium it is a referral', async () => {
  const env = fakeEnv();
  await handleBeacon(beacon({ d: 'flisk.sh', p: '/', r: 'https://flisk.sh/', us: 'partner' }), env);
  expect(env.points[0].blobs.slice(1, 3)).toEqual(['partner', 'Referral']);
});

test('readers of Hacker News through other sites and apps count as Hacker News', () => {
  for (const r of ['https://hn.algolia.com/?q=x', 'https://hckrnews.com/', 'android-app://com.growse.android.io.github.hidroh.materialistic/']) expect(classifySource(r, 'flisk.sh')).toEqual({ source: 'Hacker News', channel: 'Social' });
});

test('a.js: the first page sends the referrer, a route change its own site, and neither after a reload', () => {
  const run = (type) => {
    const sent = [], location = { pathname: '/', search: '', hash: '', origin: 'https://flisk.sh' };
    const history = { pushState: (_s, _t, path) => { location.pathname = path; } };
    const g = { document: { currentScript: { getAttribute: (k) => (k === 'data-domain' ? 'flisk.sh' : null) }, documentElement: { getAttribute: () => null }, referrer: 'https://news.ycombinator.com/', visibilityState: 'visible' },
      navigator: { userAgent: 'Chrome', sendBeacon: (_u, b) => sent.push(JSON.parse(b)) }, location, history, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener() {},
      performance: { getEntriesByType: () => [{ type }] }, setTimeout: (f) => f(), window: {} };
    new Function(...Object.keys(g), read('a.js'))(...Object.values(g));
    history.pushState(null, '', '/docs/');
    history.pushState(null, '', '/docs/');
    return sent.map((b) => [b.p, b.r]);
  };
  expect(run('navigate')).toEqual([['/', 'https://news.ycombinator.com/'], ['/docs/', 'https://flisk.sh']]);
  expect(run('reload')).toEqual([['/docs/', 'https://flisk.sh']]);
});

test('the lists leave out the same site and say Unknown', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return q.includes('blob2 AS k') ? [{ k: 'Direct / None', v: '4' }, { k: 'GitHub', v: '2' }] : q.includes('blob3 AS k') ? [{ k: 'Direct', v: '4' }] : []; };
  const out = await siteStats({}, 'flisk.sh', '30d', ['sources', 'channels', 'pages'], { sql, cache: fakeCache() });
  expect(out.panels.sources).toEqual([{ k: 'Unknown', v: 4 }, { k: 'GitHub', v: 2 }]);
  expect(out.panels.channels).toEqual([{ k: 'Unknown', v: 4 }]);
  expect(seen.find((q) => q.includes('blob2 AS k'))).toContain("blob2 != 'Same site'");
  expect(seen.find((q) => q.includes('blob3 AS k'))).toContain("blob3 != 'Same site'");
  expect(seen.find((q) => q.includes('blob1 AS k'))).not.toContain('Same site');
});

test('Unknown says where those people landed', async () => {
  const row = (page, source, visits) => ({ page, source, visits: String(visits), one: '1', quiet: '1' });
  const sql = async (q) => (q.includes('argMin') ? [row('/', 'Direct / None', 5), row('/', 'GitHub', 3), row('/blog/a/', 'Direct / None', 2)] : []);
  const out = await siteStats({}, 'flisk.sh', '30d', ['arrivals'], { sql, cache: fakeCache() });
  expect(out.panels.arrivals.map((x) => [x.k, x.v, x.landed])).toEqual([['Unknown', 7, [{ k: '/', v: 5 }, { k: '/blog/a/', v: 2 }]], ['GitHub', 3, undefined]]);
});

test('the log says Unknown for a page view only: a click or an event has no source of its own', async () => {
  const sql = async () => ['', 'click', 'event'].map((kind) => ({ t: '2026-12-27 10:00:00', kind, source: 'Direct / None' }));
  expect((await siteLogs({}, 'flisk.sh', {}, { sql, cache: fakeCache() })).map((x) => x.source)).toEqual(['Unknown', '', '']);
  let q = '';
  await searchVisits({}, ['flisk.sh'], 'unknown', { sql: async (x) => { q = x; return []; }, cache: fakeCache() });
  expect(q).toContain("blob14 = '' AND blob2 = 'Direct / None'");
});

test('the same site is never named as where a person came from', () => {
  const r = (min, source) => ({ site: 'flisk.sh', visitor: 'a', t: `2026-12-27 10:0${min}:00`, kind: '', path: '/', source, net: 'AS1', city: 'X' });
  expect(groupVisitors([r(1, 'Direct / None'), r(2, 'Same site')])[0].source).toBe('');
  expect(groupVisitors([r(1, 'Same site'), r(2, 'GitHub')])[0].source).toBe('GitHub');
  const zero = { visitors: 100, visits: 0, pageviews: 0 };
  const said = JSON.stringify(insights({ current: zero, previous: zero, series: [] }, { sources: [{ k: 'Unknown', v: 90 }, { k: 'direct', v: 60 }, { k: 'GitHub', v: 50 }] }));
  expect(said).not.toContain('Unknown sent');
  expect(said).not.toContain('direct sent');
  expect(said).toContain('GitHub sent 50');
});

test('a scraper is left out on its second page too', () => {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE ${DATASET} (blob2, blob6, blob7, blob19)`);
  for (const s of ['Direct / None', 'Same site', 'GitHub']) db.query(`INSERT INTO ${DATASET} VALUES (?, 'Linux', 'Desktop', 'AS1 Code200')`).run(s);
  expect(db.query(`SELECT blob2 AS s FROM ${DATASET} WHERE ${NOT_PROXY}`).all()).toEqual([{ s: 'GitHub' }]);
});

test('a crawler on HostRoyale addresses is left out by network number, whatever name Cloudflare gives it', () => {
  const linux = { os: 'Linux', device: 'Desktop' };
  expect(isProxyBrowser({ ...linux, network: 'AS203020 Private Customer' })).toBe(true);
  expect(isProxyBrowser({ ...linux, network: 'AS2030201 Private Customer' })).toBe(false);
  expect(isProxyBrowser({ ...linux, network: 'AS5603 Telekom Slovenije' })).toBe(false);
  expect(isProxyBrowser({ os: 'Windows', device: 'Desktop', network: 'AS203020 Private Customer' })).toBe(false);
  expect(NOT_PROXY).toContain("lower(blob19) LIKE 'as203020 %'");
});

test('the click map and scroll depth of such a crawler are not stored', async () => {
  resetSitesCache();
  const env = fakeEnv({ DB: sqliteD1() });
  const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36';
  const send = async (cf) => {
    const req = beacon({ e: 'scroll', d: 'flisk.sh', p: '/', v: 'desktop', m: 0.5 }, { 'user-agent': ua });
    Object.defineProperty(req, 'cf', { value: cf });
    await handleBeacon(req, env);
    return env.DB.db.query('SELECT COUNT(*) AS n FROM scrolls').get().n;
  };
  expect(await send({ asn: 203020, asOrganization: 'Private Customer' })).toBe(0);
  expect(await send({ asn: 5603, asOrganization: 'Telekom Slovenije' })).toBeGreaterThan(0);
});
