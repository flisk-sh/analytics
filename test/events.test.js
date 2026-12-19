import { beforeEach, expect, test } from 'bun:test';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { siteLogs, siteStats } from '../src/stats.js';
import { dashboardPage } from '../src/ui.js';
import { beacon, fakeCache, fakeEnv } from './helpers.js';
import { trackerSrc, read } from './tracker-src.js';

beforeEach(() => resetSitesCache());

test('an event writes one data point of its own kind with a cleaned name', async () => {
  const env = fakeEnv();
  await handleBeacon(beacon({ d: 'flisk.sh', e: 'event', p: '/docs/?k=1', n: ' Install Copied<> ' }, { 'accept-language': 'nl' }), env);
  expect(env.points).toHaveLength(1);
  const { blobs } = env.points[0];
  expect([blobs[0], blobs[13], blobs[14], blobs[15]]).toEqual(['/docs/', 'event', 'install-copied', '']);
});

test('an event with no usable name writes nothing, never a pageview', async () => {
  const env = fakeEnv();
  for (const n of [undefined, '', '<>']) await handleBeacon(beacon({ d: 'flisk.sh', e: 'event', p: '/', n }), env);
  expect(env.points).toHaveLength(0);
});

test('the events panel and the log read events apart from pageviews and link clicks', async () => {
  const seen = [];
  const sql = async (q) => {
    seen.push(q);
    if (q.includes('ORDER BY t DESC')) return [{ t: '2026-12-07 10:00:00', kind: 'event', path: '/', target: 'key_created' }];
    return q.includes('AS k') ? [{ k: 'key_created', v: '2' }] : [];
  };
  const out = await siteStats({}, 'flisk.sh', '7d', ['events'], { sql, cache: fakeCache() });
  expect(out.panels.events).toEqual([{ k: 'key_created', v: 2 }]);
  expect(seen.find((q) => q.includes('blob15 AS k'))).toContain("blob14 = 'event'");
  const log = await siteLogs({}, 'flisk.sh', { kind: 'event' }, { sql, cache: fakeCache() });
  expect(log[0]).toMatchObject({ kind: 'event', target: 'key_created' });
  expect(seen.at(-1)).toContain("AND blob14 = 'event'");
  expect(dashboardPage('odykyi', 'flisk.sh')).toContain("['Events','events']");
});

const run = async (privacy) => {
  const src = trackerSrc;
  const sent = [], clicks = [], window = {};
  const script = { getAttribute: (k) => (k === 'data-domain' ? 'flisk.sh' : null) };
  const document = { currentScript: script, referrer: '', visibilityState: 'visible', documentElement: { getAttribute: () => null }, addEventListener() {} };
  const navigator = { userAgent: 'Mozilla', ...privacy, sendBeacon: (_, body) => sent.push(JSON.parse(body)) };
  new Function('window', 'document', 'navigator', 'location', 'history', 'addEventListener', 'sessionStorage', 'performance', 'innerWidth', src)(
    window, document, navigator, { pathname: '/', search: '', hash: '', host: 'flisk.sh' }, {},
    (type, fn) => type === 'click' && clicks.push(fn), { getItem: () => 's', setItem() {} }, { getEntriesByType: () => [] }, 1280,
  );
  const tagged = (attrs) => {
    const el = { getAttribute: (k) => attrs[k] ?? null, matches: () => false, tagName: 'BUTTON' };
    const target = { closest: (sel) => (sel.includes('data-cta') ? el : null) };
    return { pageX: 0, pageY: 0, target, composedPath: () => [target] };
  };
  window.flisk('key_created');
  window.flisk('key_created');
  for (const e of [tagged({ 'data-cta': 'hero_copy_demo' }), tagged({ 'data-cta': 'hero_copy_demo' }), tagged({ 'data-flisk-event': 'link_published' })]) clicks.forEach((fn) => fn(e));
  return sent.filter((b) => b.e === 'event').map((b) => b.n);
};

test('a.js counts window.flisk() every time and a tagged click once per name', async () => {
  expect(await run({})).toEqual(['key_created', 'key_created', 'hero_copy_demo', 'link_published']);
});

test('under Do Not Track or Global Privacy Control only window.flisk() is sent', async () => {
  for (const privacy of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) expect(await run(privacy)).toEqual(['key_created', 'key_created']);
});

test('h.js, the clicks and scroll part, stays under the 2 KB gzipped flisk-sh/website accepts', () => {
  expect(Bun.gzipSync(read('h.js'), { level: 9 }).length).toBeLessThan(2048);
});

// The north star (docs/gel.json): what a visitor downloads to be counted, a.js, is at least 1.25x smaller than
// Plausible's script.js (1285 bytes gzipped when measured). 1000 leaves room for Plausible to shrink a little.
test('a.js, all a visitor needs to be counted, stays at most 1000 bytes gzipped (the north star)', () => {
  expect(Bun.gzipSync(read('a.js'), { level: 9 }).length).toBeLessThanOrEqual(1000);
});
