import { beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { BLOBS, handleBeacon, resetSitesCache } from '../src/ingest.js';
import { ORG_PAGES } from '../src/org.js';
import { makeSession } from './session.js';
import { siteStats, sitesOverview, stuckVisitors } from '../src/stats.js';
import { dashboardPage } from '../src/ui.js';
import { beacon, fakeCache, fakeEnv, sqliteD1 } from './helpers.js';
import { read } from './tracker-src.js';

const { site: ORG_SITE, name: ORG_NAME } = ORG_PAGES['org-profile'];
const MEMBERS = ORG_PAGES['org-members'].site;
beforeEach(resetSitesCache);
const chat = (b) => beacon({ d: 'chat.flisk.si', s: 'sid1', p: '/', ...b }, { origin: 'https://chat.flisk.si' });
const click = { us: 'github', um: 'org-profile', u: 'own-coffee' };
const withOrg = (owner = 'odykyi') => { const env = fakeEnv(); env.sites.set(ORG_SITE, owner); env.sites.set(MEMBERS, owner); return env; };
const get = (p, name) => p.blobs[BLOBS.indexOf(name)];

test('a click on an org page link counts on the site it opens and once on the org page, with the link as the page', async () => {
  const env = withOrg();
  await handleBeacon(chat(click), env);
  expect(env.points.map((p) => p.indexes[0])).toEqual(['chat.flisk.si', ORG_SITE]);
  const [own, org] = env.points;
  expect([get(own, 'path'), get(own, 'source')]).toEqual(['/', 'GitHub']);
  expect([get(org, 'path'), get(org, 'source'), get(org, 'kind')]).toEqual(['/own-coffee', 'chat.flisk.si', '']);
  expect(get(org, 'visitor')).not.toBe(get(own, 'visitor'));
});

test('the page members see is counted apart from the public one', async () => {
  const env = withOrg();
  await handleBeacon(chat({ ...click, um: 'org-members' }), env);
  await handleBeacon(chat({ e: 'event', n: 'owned', om: 'org-members', o: 'own-coffee' }), env);
  await handleBeacon(chat({ e: 'event', n: 'owned', om: 'constructor', o: 'own-coffee' }), env);
  expect(env.points.map((p) => p.indexes[0])).toEqual(['chat.flisk.si', MEMBERS, 'chat.flisk.si', MEMBERS, 'chat.flisk.si']);
});

test('an event later in that visit says which link it came through', async () => {
  const env = withOrg();
  await handleBeacon(chat({ e: 'event', n: 'owned', om: 'org-profile', o: 'own-coffee' }), env);
  expect(env.points).toHaveLength(2);
  expect(get(env.points[0], 'target')).toBe('owned');
  expect([get(env.points[1], 'path'), get(env.points[1], 'target')]).toEqual(['/own-coffee', 'own-coffee → owned']);
});

test('nothing is counted twice for other visits, without the org row, or for another owner\'s org row', async () => {
  const env = withOrg();
  await handleBeacon(chat({ ...click, um: 'social' }), env);
  await handleBeacon(chat({ um: 'org-profile' }), env);
  await handleBeacon(chat({ e: 'event', n: 'owned' }), env);
  await handleBeacon(chat({ e: 'click', l: 'example.com/x', o: 'own-coffee', ...click }), env);
  expect(env.points.filter((p) => p.indexes[0] === ORG_SITE)).toEqual([]);
  for (const e of [fakeEnv(), withOrg('someone')]) {
    resetSitesCache();
    await handleBeacon(chat(click), e);
    expect(e.points).toHaveLength(1);
  }
});

test('h.js keeps the link for the tab, even when the page took the query off its address', () => {
  const run = (nav, store = new Map()) => {
    const sent = [], win = { flisk: Object.assign((n) => sent.push({ n }), { P: (o) => sent.push(o) }) };
    new Function('window', 'addEventListener', 'navigator', 'location', 'document', 'performance', 'sessionStorage', read('h.js'))(win, () => {}, { doNotTrack: '1' }, { pathname: '/', search: '' }, { documentElement: {} },
      { getEntriesByType: () => [{ name: nav }] }, { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
    win.flisk('owned');
    return { sent, store };
  };
  const first = run('https://chat.flisk.si/?q=x&utm_medium=org-profile&utm_campaign=own-coffee');
  expect(first.sent).toEqual([{ e: 'event', p: '/', n: 'owned', om: 'org-profile', o: 'own-coffee' }]);
  expect(run('https://chat.flisk.si/', first.store).sent[0].o).toBe('own-coffee');
  expect(run('https://chat.flisk.si/?utm_medium=social&utm_campaign=x').sent).toEqual([{ n: 'owned' }]);
});

test('the sites list names the org page; its stats leave out bounce, duration and advice', async () => {
  const sql = async (q) => (q.startsWith('SELECT SUM(n) AS v') ? [{ v: '5' }] : q.includes('FROM (SELECT') ? [{ sessions: '5', bounces: '5', dur: '0' }] : q.includes('GROUP BY') ? [] : [{ pv: '5', uv: '5', visits: '5', v: '1' }]);
  const list = await sitesOverview({}, ['chat.flisk.si', ORG_SITE], { sql, cache: fakeCache() });
  expect(list.map((s) => s.name).sort()).toEqual([ORG_NAME, 'chat.flisk.si'].sort());
  const out = await siteStats({}, ORG_SITE, '30d', ['pages', 'insights'], { sql, cache: fakeCache() });
  expect([out.current.visitors, out.current.bounceRate, out.current.duration, out.insights]).toEqual([5, null, null, undefined]);
  const asked = [];
  await stuckVisitors({}, ['chat.flisk.si', ORG_SITE, MEMBERS], {}, { sql: async (q) => { asked.push(q); return []; }, cache: fakeCache() });
  expect(asked[0]).not.toContain(ORG_SITE);
});

test('its dashboard is the usual one, without what GitHub cannot run', async () => {
  const page = dashboardPage('odykyi', ORG_SITE), js = page.split('<script>').pop().split('</script>')[0];
  expect(() => new Function(js)).not.toThrow();
  expect(page).toContain(`<title>${ORG_NAME}`);
  expect(page).toContain('href="https://github.com/flisk-sh"');
  for (const gone of ['https://flisk-sh.github', '/install', 'id="heat"', 'id="stuck"']) expect(page.split('<script>window.__SITE')[0]).not.toContain(gone);
  const env = withOrg();
  const cookie = (await makeSession(env, 'odykyi')).split(';')[0];
  const res = await handle(new Request(`https://analytics.flisk.si/site/${ORG_SITE}/install`, { headers: { cookie } }), env);
  expect(res.headers.get('location')).toBe(`/site/${ORG_SITE}`);
});

test('the migration gives both org pages to the owner of chat.flisk.si, once', () => {
  const { db } = sqliteD1();
  const sql = readFileSync(new URL('../migrations/0004_org_page.sql', import.meta.url), 'utf8');
  db.exec(sql); db.exec(sql);
  expect(db.query('SELECT owner FROM sites WHERE domain = ?').all(ORG_SITE)).toEqual([{ owner: 'odykyi' }]);
  expect(db.query('SELECT owner FROM sites WHERE domain = ?').all(MEMBERS)).toEqual([{ owner: 'odykyi' }]);
});
