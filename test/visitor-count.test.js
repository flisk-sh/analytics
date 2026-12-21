import { beforeEach, expect, test } from 'bun:test';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { sitesOverview, siteStats } from '../src/stats.js';
import { beacon, fakeCache, fakeEnv } from './helpers.js';
import { trackerSrc } from './tracker-src.js';

beforeEach(() => resetSitesCache());

test('the sites list and the site view count the same thing: the daily hash over the same pageview window, never the city', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return []; };
  await siteStats({}, 'flisk.sh', '30d', ['sources', 'visitorlangs'], { sql, cache: fakeCache() });
  await sitesOverview({}, ['flisk.sh'], { sql, cache: fakeCache() });
  for (const q of seen) { expect(q).not.toContain('blob12'); expect(q).not.toContain('${'); }
  const view = seen.find((q) => q.includes('AS uv'));
  const list = seen.find((q) => q.includes('AS last'));
  for (const q of [view, list]) {
    expect(q).toContain('COUNT(DISTINCT blob8)');
    expect(q).toContain("blob14 = '' AND timestamp > NOW() - INTERVAL '30' DAY");
  }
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
