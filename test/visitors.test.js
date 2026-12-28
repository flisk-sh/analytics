// Active visitors (docs/adr/0009): src/visitors.js, /visitors and the links in the log.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { resetHiddenCache } from '../src/stats.js';
import { createToken } from '../src/tokens.js';
import { VISITORS_JS, dashboardPage, sitesPage } from '../src/ui.js';
import { activeVisitors, groupVisitors, like } from '../src/visitors.js';
import { fakeCache, fakeEnv, sqliteD1, UA } from './helpers.js';
import { makeSession } from './session.js';

const row = (t, over = {}) => ({ t: `2026-12-${t}`, site: 'flisk.sh', kind: '', path: '/', target: '', source: 'Direct / None', visitor: `h${t.slice(0, 2)}`, net: 'AS1 Home', country: 'United States', city: 'San Mateo', browser: 'Chrome', os: 'Windows', device: 'Desktop', ...over });
const LEAD = [row('19 06:28:00', { kind: 'event', target: 'pricing_free' }), row('19 06:28:05', { path: '/docs/quickstart/' }), row('22 06:36:00'), row('22 06:44:00', { path: '/sandbox/' }), row('22 07:44:00')];

test('one visitor on two days: active minutes leave out long gaps, and the signs of a lead are said in words', () => {
  const [v, ...rest] = groupVisitors([...LEAD].reverse());
  expect(rest).toEqual([]);
  expect([v.minutes, v.days, v.people, v.actions, v.sites]).toEqual([8, 2, 1, 5, ['flisk.sh']]);
  expect(v.lead).toEqual(['Came back on 2 days', 'Looked at pricing_free']);
  expect(v.steps[0]).toEqual({ t: '2026-12-19T06:28:00Z', site: 'flisk.sh', kind: 'event', path: '/', target: 'pricing_free' });
});
test('two people behind one network are not a lead, and another browser is another visitor', () => {
  const two = groupVisitors([...LEAD, row('22 06:37:00', { visitor: 'other' })]);
  expect([two[0].people, two[0].lead]).toEqual([2, []]);
  expect(groupVisitors([...LEAD, row('22 08:00:00', { browser: 'Firefox' })])).toHaveLength(2);
});
test('trouble is shown with its site', () => {
  const [v] = groupVisitors(['01', '02', '03'].map((s) => row(`22 06:36:${s}`, { kind: 'event', target: 'install_fail' })));
  expect(v.trouble.map((t) => t.code)).toEqual(['said_stuck', 'same_button_again']);
  expect(v.trouble[0].detail).toStartWith('flisk.sh: ');
});
test('a value cannot leave its quotes', () => {
  expect(like("x' OR 1=1 --%\\")).toBe("'x_ OR 1_1 --__'");
  expect(like('AS7018 AT&T Enterprises, LLC')).toBe("'AS7018 AT_T Enterprises, LLC'");
});
test('the list asks for the busiest groups and then their steps; one visitor is one question', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return q.includes('COUNT()') ? [{ ...row('22 06:36:00'), n: '9' }, { ...row('22 06:36:00', { city: 'Oslo' }), n: '2' }] : LEAD; };
  expect((await activeVisitors({}, ['flisk.sh', 'chat.flisk.si'], {}, { sql, cache: null })).visitors).toHaveLength(1);
  expect(seen).toHaveLength(2);
  expect(seen[1]).toContain("blob12 LIKE 'San Mateo'");
  expect(seen[1]).not.toContain('Oslo');
  await activeVisitors({}, ['flisk.sh'], { city: 'San Mateo', net: null }, { sql, cache: null });
  expect(seen).toHaveLength(3);
  expect(seen[2]).toContain("AND blob12 LIKE 'San Mateo' ORDER BY");
});

const realFetch = globalThis.fetch, realCaches = globalThis.caches;
beforeEach(() => { resetHiddenCache(); globalThis.caches = { default: fakeCache() }; globalThis.fetch = async () => Response.json({ data: [] }); });
afterEach(() => { globalThis.fetch = realFetch; globalThis.caches = realCaches; });
test("only Flisk's own people get it, in a browser: no other owner and no API key", async () => {
  const env = fakeEnv({ OPEN_SIGN_IN: '1', DB: sqliteD1({ 'flisk.sh': 'odykyi', 'a.example': 'ada' }), CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x' });
  const as = async (login, path) => handle(new Request(`https://analytics.flisk.si${path}`, { headers: { cookie: (await makeSession(env, login)).split(';')[0], 'user-agent': UA } }), env);
  expect((await as('odykyi', '/visitors')).status).toBe(200);
  expect((await as('odykyi', '/api/visitors')).status).toBe(200);
  expect((await as('ada', '/visitors')).status).toBe(404);
  expect((await as('ada', '/api/visitors')).status).toBe(403);
  const { token } = await createToken(env, 'odykyi', 'agent');
  expect((await handle(new Request('https://analytics.flisk.si/api/visitors', { headers: { authorization: `Bearer ${token}` } }), env)).status).toBe(403);
});
test('the links are only on the pages of our own people', () => {
  expect(() => new Function(VISITORS_JS)).not.toThrow();
  expect(sitesPage('a', true)).toContain('href="/visitors"');
  expect(sitesPage('a')).not.toContain('href="/visitors"');
  expect(dashboardPage('a', 'flisk.sh', true)).toContain('window.__OWN=1');
  expect(dashboardPage('a', 'flisk.sh')).not.toContain('window.__OWN=1');
});

test('with many sites and hidden visits every query stays under the 10,000 characters Analytics Engine takes', async () => {
  const domains = Array.from({ length: 120 }, (_, i) => `a-rather-long-site-name-${i}.flisk.si`);
  const rules = Array.from({ length: 12 }, (_, i) => ({ owner: 'o', country: 'NL', city: `Town ${i}`, os: 'macOS', before: Date.UTC(2026, 11, 1) }));
  const DB = { prepare: (q) => ({ all: async () => ({ results: q.includes('hidden_visits') ? rules : domains.map((domain) => ({ domain, owner: 'o' })) }) }) };
  const sent = [];
  globalThis.fetch = async (_, init) => {
    sent.push(init.body);
    const long = 'x'.repeat(100);
    return Response.json({ data: init.body.includes('COUNT()') ? Array.from({ length: 15 }, (_, i) => ({ net: long, country: 'NL', city: `City ${i}`, browser: 'Safari', os: 'macOS', device: 'Desktop', n: '9' })) : [] });
  };
  await activeVisitors({ DB }, domains, {}, { cache: null });
  expect(sent.length).toBe(12);
  expect(Math.max(...sent.map((q) => q.length))).toBeLessThan(10_000);
  expect(sent.every((q) => q.includes('NOT (index1 IN ('))).toBe(true);
});
