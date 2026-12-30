// The search box finds visits: src/stats.js searchVisits, GET /api/search and SEARCH_JS in src/ui.js.
import { Database } from 'bun:sqlite';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { resetHiddenCache, searchVisits, searchWords } from '../src/stats.js';
import { SEARCH_JS, dashboardPage, sitesPage } from '../src/ui.js';
import { fakeCache, fakeEnv, sqliteD1, UA } from './helpers.js';
import { makeSession } from './session.js';

const realFetch = globalThis.fetch, realCaches = globalThis.caches;
let sent;
beforeEach(() => {
  resetHiddenCache(); sent = []; globalThis.caches = { default: fakeCache() };
  // The look for crawlers, which all reads share for an hour (docs/adr/0037), is not one of the searches.
  globalThis.fetch = async (_u, o) => { if (!o.body.includes('HAVING direct')) sent.push(o.body); return Response.json({ data: [{ site: 'flisk.sh', t: '2026-12-25 11:43:11', kind: '', path: '/uk/', network: 'AS47898 RPC HomeNet Ltd.' }] }); };
});
afterEach(() => { globalThis.fetch = realFetch; globalThis.caches = realCaches; });
const get = async (login, path) => {
  const env = fakeEnv({ DB: sqliteD1({ 'flisk.sh': 'odykyi', 'chat.flisk.si': 'odykyi', 'theirs.example': 'ada' }), ALLOWED_LOGINS: 'odykyi,ada', CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x' });
  return handle(new Request(`https://analytics.flisk.si${path}`, { headers: { cookie: (await makeSession(env, login)).split(';')[0], 'user-agent': UA } }), env);
};

// The query on SQLite: the same words, without the date functions of Analytics Engine.
async function find(q, visits) {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE flisk_analytics (timestamp, index1, blob1, blob2, blob4, blob5, blob6, blob10, blob11, blob12, blob14, blob15, blob19, blob20)');
  for (const v of visits) db.query("INSERT INTO flisk_analytics VALUES ('2026-12-25 10:00:00', 'flisk.sh', ?, 'GitHub', ?, 'Firefox', 'Windows', '', '', ?, '', '', ?, '')").run(v.path, v.country, v.city, v.net);
  const sql = async (x) => db.query(x.replace(" AND timestamp > NOW() - INTERVAL '30' DAY", '')).all();
  return (await searchVisits({}, ['flisk.sh'], q, { sql, cache: null })).events.map((e) => e.path);
}
const VISITS = [{ path: '/uk/', country: 'Ukraine', city: 'Vinnytsya', net: 'AS47898 RPC HomeNet Ltd.' }, { path: '/', country: 'Poland', city: 'Warsaw', net: 'AS208172 Warsaw-Network' }, { path: '/long', country: 'Poland', city: 'Warsaw', net: 'AS478981 Other' }];

test('finds a visit by network number, place, page and several words, and never a longer number', async () => {
  expect(await find('AS47898', VISITS)).toEqual(['/uk/']);
  expect(await find('47898', VISITS)).toEqual(['/uk/', '/long']);
  expect(await find('warsaw', VISITS)).toEqual(['/', '/long']);
  expect(await find('Poland as208172 firefox', VISITS)).toEqual(['/']);
  expect(await find('/uk', VISITS)).toEqual(['/uk/']);
  expect(await find('nothing', VISITS)).toEqual([]);
});
test('a search cannot leave its quotes, and one letter asks nothing', async () => {
  expect(searchWords("x' OR '1'='1 %\\ ); DROP")).toEqual(['x', 'or', '1', 'drop']);
  expect(searchWords('Київ')).toEqual(['київ']);
  let asked = 0;
  for (const q of ['', 'a', "'%'", null]) expect((await searchVisits({}, ['flisk.sh'], q, { sql: async () => { asked++; return []; }, cache: null })).events).toEqual([]);
  expect(asked).toBe(0);
});
test('/api/search looks in all sites of this person, or in one, and never in somebody else\'s', async () => {
  const all = await get('odykyi', '/api/search?q=AS47898');
  expect(await all.json()).toMatchObject({ truncated: false, events: [{ site: 'flisk.sh', path: '/uk/', kind: 'pageview' }] });
  expect(sent[0]).toContain("index1 IN ('chat.flisk.si', 'flisk.sh')");
  expect(sent[0]).not.toContain('theirs.example');
  await get('odykyi', '/api/search?q=AS47898&site=chat.flisk.si');
  expect(sent[1]).toContain("index1 IN ('chat.flisk.si')");
  expect((await get('odykyi', '/api/search?q=AS47898&site=theirs.example')).status).toBe(404);
  expect(sent).toHaveLength(2);
});
test('both pages carry the search, and it writes answers as text, never as HTML', () => {
  expect(() => new Function(SEARCH_JS)).not.toThrow();
  for (const page of [sitesPage('odykyi'), dashboardPage('odykyi', 'chat.flisk.si')]) { expect(page).toContain(SEARCH_JS); expect(page).toContain('id="psay"'); }
  expect(SEARCH_JS).not.toContain('innerHTML');
});
