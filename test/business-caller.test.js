// Flisk Business as a caller (flisk-sh/connectors ADR 0143): two reads for the signed-in person, and nothing else.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { base64url } from 'jose';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { CALLERS, limitedStats } from '../src/service-callers.js';
import { signServiceJwt } from '../src/service-jwt.js';
import { fakeEnv } from './helpers.js';

const KID = '202612220000';
const AUD = 'https://analytics.flisk.si';
const realFetch = globalThis.fetch;
let privateKey;
let env;

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  privateKey = base64url.encode(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)));
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  env = fakeEnv({ [`FS1_PUB_BUSINESS_${KID}`]: jwk.x, [`FS1_PUB_PLATFORM_${KID}`]: jwk.x });
  env.sites.set('theirs.example', 'someone');
  // Analytics Engine: every query answers one row that fits all of them.
  globalThis.fetch = async () => Response.json({ data: [{ site: 'flisk.sh', t: '2026-12-21 00:00:00', last: '2026-12-21 10:11:12', k: '/', v: 3, pv: 5, uv: 3, visits: 4, sessions: 4, bounces: 1, dur: 30 }] });
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const token = (over = {}) => signServiceJwt({ iss: 'business', kid: KID, aud: AUD, login: 'odykyi', action: 'list_sites', why: 'person', ...over }, privateKey, Math.floor(Date.now() / 1000));
const call = async (path, { method = 'GET', body, headers = {}, ...claims } = {}) => {
  resetSitesCache();
  return handle(new Request(`${AUD}${path}`, { method, body, headers: { authorization: `Bearer ${await token(claims)}`, ...headers } }), env);
};
const stats = (query, claims) => call(`/api/stats?${query}`, { action: 'site_stats', ...claims });
const GOOD = 'site=flisk.sh&range=7d&parts=pages,channels';
const codeOf = async (r) => [r.status, (await r.json()).code];

test('list_sites gives only the person\'s sites, and only numbers', async () => {
  const r = await call('/api/sites');
  expect(r.status).toBe(200);
  const { sites } = await r.json();
  expect(sites.map((s) => s.domain).sort()).toEqual(['chat.flisk.si', 'flisk.sh']);
  for (const s of sites) expect(Object.keys(s)).toEqual(['domain', 'total', 'previous', 'change', 'days']);
  expect(sites[0].days).toHaveLength(30);
});

test('site_stats gives visitors, page views, top pages and channels, for 7d or 30d', async () => {
  for (const range of ['7d', '30d']) {
    const r = await stats(`site=flisk.sh&range=${range}&parts=pages,channels`);
    expect(r.status).toBe(200);
    const out = await r.json();
    expect(Object.keys(out)).toEqual(['site', 'range', 'current', 'previous', 'step', 'series', 'panels']);
    expect(out.current).toEqual({ visitors: 3, pageviews: 5 });
    expect(Object.keys(out.series[0])).toEqual(['t', 'v', 'pv']);
    expect(out.panels).toEqual({ pages: [{ k: '/', v: 3 }], channels: [{ k: '/', v: 3 }] });
  }
});

test('a list is cut at ten rows', () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ k: `/${i}`, v: 1 }));
  expect(limitedStats({ current: {}, previous: {}, series: [], panels: { pages: rows } }).panels.pages).toHaveLength(10);
});

test('another part is refused, also when parts is left out', async () => {
  for (const parts of ['&parts=cities', '&parts=pages,countries', '&parts=insights', '&parts=languages', '&parts=nothing', '']) {
    expect(await codeOf(await stats(`site=flisk.sh&range=30d${parts}`))).toEqual([403, 'outside_caller_limits']);
  }
});

test('another range, a custom window and another interval are refused', async () => {
  for (const query of ['range=today', 'range=12m', 'range=nonsense', 'range=30d&from=0&to=3600000', 'from=0', 'to=3600000', 'range=30d&by=hour']) {
    expect(await codeOf(await stats(`site=flisk.sh&parts=pages&${query}`))).toEqual([403, 'outside_caller_limits']);
  }
});

test('a site that is not the person\'s gives no numbers', async () => {
  expect(await codeOf(await stats('site=theirs.example&range=7d&parts=pages'))).toEqual([404, 'site_not_found']);
});

test('a person who is not invited is refused', async () => {
  expect(await codeOf(await call('/api/sites', { login: 'stranger' }))).toEqual([403, 'not_on_the_list']);
  expect(await codeOf(await stats(GOOD, { login: 'stranger' }))).toEqual([403, 'not_on_the_list']);
});

test('a name that now belongs to another account is refused', async () => {
  const db = env.DB;
  env.DB = { prepare: (sql) => (/FROM people/.test(sql) ? { bind: () => ({ first: async () => ({ github_id: 7 }) }) } : db.prepare(sql)) };
  try {
    expect((await call('/api/sites', { githubId: 7 })).status).toBe(200);
    expect(await codeOf(await call('/api/sites', { githubId: 8 }))).toEqual([403, 'other_account']);
    expect(await codeOf(await stats(GOOD, { githubId: 8 }))).toEqual([403, 'other_account']);
  } finally {
    env.DB = db;
  }
});

test('every other action is refused', async () => {
  const others = [
    ['/api/sites', { method: 'POST', action: 'add_site', body: '{"domain":"new.example"}' }],
    ['/api/install?site=flisk.sh', { action: 'install_snippet' }],
    ['/api/heatmap?site=flisk.sh', { action: 'click_heatmap' }],
    ['/api/stuck', { action: 'stuck_visitors' }],
    ['/api/clicks?site=flisk.sh', { action: 'site_stats' }],
    ['/api/logs?site=flisk.sh', { action: 'site_stats' }],
    ['/api/endowment?site=flisk.sh', { action: 'site_stats' }],
    ['/mcp', { method: 'POST', body: '{}' }],
    // A token for one of its two reads does not open the other.
    [`/api/stats?${GOOD}`, {}],
  ];
  for (const [path, opts] of others) expect([path, (await call(path, opts)).status]).toEqual([path, 401]);
  expect(env.sites.has('new.example')).toBe(false);
});

test('only why person, only with the business key, and never from a browser', async () => {
  for (const why of ['approved', 'cleanup']) expect((await call('/api/sites', { why })).status).toBe(401);
  expect((await call('/api/sites', { iss: 'connectors', why: 'approved' })).status).toBe(401);
  expect((await call('/api/sites', { headers: { origin: 'https://business.flisk.si' } })).status).toBe(401);
});

test('GET /fs1/check answers 204 for a test token signed with the business key', async () => {
  expect((await call('/fs1/check', { action: 'check', why: 'cleanup' })).status).toBe(204);
});

test('Flisk Platform gets the same two reads, inside the same limits, and nothing more', async () => {
  expect(CALLERS.platform).toEqual(CALLERS.business);
  const { sites } = await (await call('/api/sites', { iss: 'platform' })).json();
  expect(Object.keys(sites[0])).toEqual(['domain', 'total', 'previous', 'change', 'days']);
  expect(Object.keys((await (await stats(GOOD, { iss: 'platform' })).json()).panels)).toEqual(['pages', 'channels']);
  expect((await stats('site=flisk.sh&range=30d&parts=cities', { iss: 'platform' })).status).toBe(403);
  expect((await stats('site=theirs.example&range=7d&parts=pages', { iss: 'platform' })).status).toBe(404);
  expect((await call('/api/sites', { iss: 'platform', method: 'POST', action: 'add_site', body: '{"domain":"new.example"}' })).status).toBe(401);
  expect((await call('/fs1/check', { iss: 'platform', action: 'check', why: 'cleanup' })).status).toBe(204);
});
