// Sign-in for everyone, with limits (docs/adr/0006-sign-in-is-open-with-limits.md). Real SQL and a fake Cache API.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { base64url } from 'jose';
import { allowed } from '../src/auth.js';
import { isTheirShipApp, refusal } from '../src/claim.js';
import { dropOldClicks } from '../src/clicks.js';
import { handle, pageAfter } from '../src/index.js';
import { hidePast } from '../src/ignore.js';
import { handleBeacon, isOwnVisit, knownSites, markOwner, resetSitesCache } from '../src/ingest.js';
import { addReads, checkReads, limit } from '../src/limits.js';
import { signServiceJwt } from '../src/service-jwt.js';
import { addSite, HOLD_DAYS, removeSite } from '../src/sites.js';
import { hiddenFilter, resetHiddenCache } from '../src/stats.js';
import { createToken } from '../src/tokens.js';
import { dashboardPage, installPage, READ_JS, snippets } from '../src/ui.js';
import { beacon, fakeCache, fakeEnv, sqliteD1, UA } from './helpers.js';
import { makeSession, sessionCookie, signIn } from './session.js';

const ORIGIN = 'https://analytics.flisk.si';
const DAY = 864e5;
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const realFetch = globalThis.fetch, realCaches = globalThis.caches;
let cache, queries;
beforeEach(() => {
  resetSitesCache(); resetHiddenCache();
  cache = fakeCache(); globalThis.caches = { default: cache };
  queries = 0;
  // The look for crawlers (docs/adr/0037) is shared by all reads for an hour and counts against nobody, so it is not counted here.
  globalThis.fetch = async (url, init) => { if (!String(url).includes('analytics_engine/sql')) throw new Error(`no network: ${url}`); if (!String(init?.body).includes('HAVING direct')) queries += 1; return Response.json({ data: [] }); };
});
afterEach(() => { globalThis.fetch = realFetch; globalThis.caches = realCaches; });

const openEnv = (over = {}, sites = { 'flisk.sh': 'odykyi' }) => fakeEnv({ OPEN_SIGN_IN: '1', DB: sqliteD1(sites), CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x', ...over });
const rows = (env, sql, ...args) => env.DB.db.query(sql).all(...args);
const sitesOf = (env, owner) => rows(env, 'SELECT domain FROM sites WHERE owner = ? ORDER BY domain', owner).map((r) => r.domain);
async function as(env, login, path, init = {}, { id = 7, at = Date.now() } = {}) {
  const cookie = (await makeSession(env, login, at, id)).split(';')[0];
  return handle(new Request(ORIGIN + path, { ...init, headers: { cookie, origin: ORIGIN, 'user-agent': UA, 'cf-connecting-ip': '203.0.113.9', ...init.headers } }), env);
}
const post = (fields) => ({ method: 'POST', body: new URLSearchParams(fields) });
const withKey = (env, token, path, init = {}) => handle(new Request(ORIGIN + path, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } }), env);
const mcp = async (env, token, name, args = {}) => (await (await withKey(env, token, '/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json()).result;

describe('who gets in', () => {
  test('everyone with OPEN_SIGN_IN = "1", only the list with anything else', () => {
    expect(allowed({ ALLOWED_LOGINS: 'odykyi', OPEN_SIGN_IN: '1' }, 'ada')).toBe(true);
    expect(allowed({ ALLOWED_LOGINS: 'odykyi', OPEN_SIGN_IN: '1' }, '')).toBe(false);
    for (const OPEN_SIGN_IN of [undefined, '', '0', 'true']) {
      expect(allowed({ ALLOWED_LOGINS: 'odykyi', OPEN_SIGN_IN }, 'ada')).toBe(false);
      expect(allowed({ ALLOWED_LOGINS: 'odykyi', OPEN_SIGN_IN }, 'odykyi')).toBe(true);
    }
  });
  test('sign-in, session, API key and service token follow the switch', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const secret = base64url.encode(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)));
    const env = openEnv({ FS1_PUB_CONNECTORS_202612220000: (await crypto.subtle.exportKey('jwk', pair.publicKey)).x });
    const { token } = await createToken(env, 'ada', 'agent');
    const jwt = () => signServiceJwt({ iss: 'connectors', kid: '202612220000', aud: ORIGIN, login: 'ada', action: 'list_sites', why: 'approved' }, secret, Math.floor(Date.now() / 1000));
    const all = async () => [(await signIn(env, { login: 'ada' })).status, (await as(env, 'ada', '/api/sites')).status, (await withKey(env, token, '/api/sites')).status, (await withKey(env, await jwt(), '/api/sites')).status];
    expect(await all()).toEqual([302, 200, 200, 200]);
    env.OPEN_SIGN_IN = undefined;
    expect(await all()).toEqual([403, 401, 401, 403]);
  });
  test('the landing page says what is true, in both languages', async () => {
    for (const [OPEN_SIGN_IN, en, hi] of [['1', 'Free, with daily limits.', 'मुफ़्त, रोज़ाना की सीमा के साथ।'], ['0', 'Not open to new people right now', 'अभी नए लोगों के लिए खुला नहीं है']]) {
      const env = openEnv({ OPEN_SIGN_IN });
      expect(await (await handle(new Request(`${ORIGIN}/`), env)).text()).toContain(en);
      expect(await (await handle(new Request(`${ORIGIN}/hi/`), env)).text()).toContain(hi);
    }
    for (const f of ['src/ui.js', 'src/index.js', 'src/i18n-hi.js', 'src/public-files.js', 'scripts/smoke.mjs', 'README.md']) expect(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).not.toMatch(/invite.only/i);
  });
  test('wrangler.toml sets every limit to what the code falls back to', () => {
    const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    for (const name of ['PERSON_SITES', 'PERSON_DOMAINS', 'PERSON_KEYS', 'PERSON_EVENTS_PER_DAY', 'PERSON_CLICKS_PER_DAY', 'PERSON_READS_PER_DAY', 'OPEN_READS_PER_DAY']) {
      expect(Number(new RegExp(`^${name} = "(\\d+)"$`, 'm').exec(toml)?.[1]), name).toBe(limit({}, name));
    }
    expect(limit({ PERSON_SITES: '0' }, 'PERSON_SITES')).toBe(0);
  });
});

describe('websites and keys', () => {
  test('three websites, also when requests race; adding one again is fine', async () => {
    const env = openEnv();
    const got = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((n) => addSite(env, 'ada', `${n}.example`)));
    expect(got.filter((r) => r.created)).toHaveLength(3);
    expect(sitesOf(env, 'ada')).toHaveLength(3);
    expect(got.find((r) => r.error)).toMatchObject({ status: 403, code: 'site_limit', error: 'You can have 3 websites here. Remove one to add another.' });
    expect(await addSite(env, 'ada', sitesOf(env, 'ada')[0])).toMatchObject({ created: false });
    const page = await as(env, 'ada', '/sites', post({ domain: 'z.example' }));
    expect(page.status).toBe(403);
    expect(await page.text()).toContain('You can have 3 websites here.');
  });
  test("Flisk's own people have no limit, and may add Flisk's domains", async () => {
    const env = openEnv();
    for (let i = 0; i < 12; i++) expect((await addSite(env, 'odykyi', `s${i}.flisk.si`)).created).toBe(true);
    for (let i = 0; i < 7; i++) expect((await createToken(env, 'odykyi', 'k')).token).toBeTruthy();
  });
  test('five keys, also when requests race, and the page says so', async () => {
    const env = openEnv();
    await Promise.all(Array.from({ length: 8 }, () => createToken(env, 'ada', 'k')));
    expect(rows(env, 'SELECT * FROM tokens')).toHaveLength(5);
    const res = await as(env, 'ada', '/keys', post({ label: 'one more' }));
    expect(res.status).toBe(403);
    expect(await res.text()).toContain('You can have 5 API keys. Revoke one to make another.');
  });
  test('a page of another app on flisk.si cannot add a website with the cookie of the person', async () => {
    const env = openEnv();
    const send = (origin) => as(env, 'ada', '/api/sites', { method: 'POST', body: '{"domain":"a.example"}', headers: { origin } });
    expect((await send('https://evil-bob.app.flisk.si')).status).toBe(403);
    expect(sitesOf(env, 'ada')).toEqual([]);
    expect((await send(ORIGIN)).status).toBe(200);
  });
});

describe('which domains a person may add', () => {
  test.each([
    ['ada', 'job-tracker-ada.app.flisk.si', true],
    ['Ada-L', 'job-tracker-ada-l.app.flisk.si', true],
    ['ada', 'job-tracker-ada-e480eb.app.flisk.si', true],
    ['ada', 'job-tracker-bob.app.flisk.si', false],
    ['ada', 'job-tracker-nada.app.flisk.si', false],
    ['ada', 'ada.app.flisk.si', false],
    ['ada', 'job-tracker-ada-evil.app.flisk.si', false],
    ['ada', 'x.job-tracker-ada.app.flisk.si', false],
    ['ada', 'job-tracker-ada.flisk.si', false],
  ])('%s and %s: %p', (login, domain, yes) => expect(isTheirShipApp(login, domain)).toBe(yes));
  test('a GitHub name that is the end of flisk-sh does not open the apps of Flisk itself', () => {
    for (const d of ['founder-flisk-sh', 'founder-flisk-sh-e480eb']) expect(refusal('sh', `${d}.app.flisk.si`), d).toContain('a Ship app of another GitHub account');
    expect(refusal('sh', 'job-tracker-sh.app.flisk.si')).toBe('');
  });
  test('an address that Ship cut at 40 characters needs 12 of the name', () => {
    const slug = (repo, owner, max = 40) => `${repo}-${owner}`.slice(0, max).replace(/-+$/, '');
    const long = 'a-very-long-github-name-with-39-letters';
    expect(isTheirShipApp(long, `${slug('job-tracker', long)}.app.flisk.si`)).toBe(true);
    expect(isTheirShipApp(long, `${slug('job-tracker', long, 33)}-e480eb.app.flisk.si`)).toBe(true);
    expect(isTheirShipApp('ada-lovelace-1815', `${slug('a-repository-name-of-many-letters-x', 'ada-lovelace-1815')}.app.flisk.si`)).toBe(false);
    expect(isTheirShipApp('a-very-long-xx', `${slug('job-tracker', long)}.app.flisk.si`)).toBe(false);
  });
  test("Flisk's domains and shared addresses are refused, however they are typed", async () => {
    const env = openEnv();
    for (const d of ['flisk.si', 'https://www.Flisk.sh/docs', 'new.flisk.si', 'app.flisk.si', 'a.b.flisk.sh', 'www.www.flisk.si', 'flisk-sh.github.io', 'flisk-sh.github', 'job-tracker-bob.app.flisk.si', 'github.io', 'vercel.app', 'co.uk', 'com.ua']) {
      expect(await addSite(env, 'ada', d), d).toMatchObject({ status: 403, code: 'not_your_domain' });
    }
    expect(sitesOf(env, 'ada')).toEqual([]);
    for (const d of ['notflisk.si', 'flisk.si.example', 'ada.github.io', 'shop.co.uk']) expect(refusal('ada', d), d).toBe('');
    expect(refusal('ada', 'job-tracker-bob.app.flisk.si')).toContain('ends in -ada.app.flisk.si');
  });
});

describe('removing a website', () => {
  test('a page asks first, the press removes it with its clicks, and only from our own pages', async () => {
    const env = openEnv({}, { 'a.example': 'ada', 'theirs.example': 'bob' });
    env.DB.db.query("INSERT INTO clicks (site, day, page, dev, x, y, kind) VALUES ('a.example', '2026-12-24', '/', 'mobile', 1, 1, 'ctl'), ('theirs.example', '2026-12-24', '/', 'mobile', 1, 1, 'ctl')").run();
    expect(dashboardPage('ada', 'a.example')).toContain('href="/site/a.example/remove"');
    expect(await (await as(env, 'ada', '/site/a.example/remove')).text()).toContain('Remove a.example?');
    expect(sitesOf(env, 'ada')).toEqual(['a.example']);
    expect((await as(env, 'ada', '/site/a.example/remove', { method: 'POST', headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await as(env, 'ada', '/site/theirs.example/remove', { method: 'POST' })).status).toBe(404);
    const res = await as(env, 'ada', '/site/a.example/remove', { method: 'POST' });
    expect([res.status, res.headers.get('location')]).toEqual([303, '/']);
    expect(sitesOf(env, 'ada')).toEqual([]);
    expect(sitesOf(env, 'bob')).toEqual(['theirs.example']);
    expect(rows(env, 'SELECT site FROM clicks')).toEqual([{ site: 'theirs.example' }]);
    expect(JSON.stringify(rows(env, 'SELECT * FROM removed_sites'))).not.toContain('ada');
  });
  test('the domain is held for its owner until the records are gone', async () => {
    const env = openEnv({}, { 'a.example': 'ada' });
    const now = Date.now();
    await removeSite(env, 'ada', 'a.example', now);
    for (const login of ['bob', 'odykyi']) expect(await addSite(env, login, 'a.example', now + 90 * DAY)).toMatchObject({ status: 409, code: 'site_held' });
    expect(await addSite(env, 'ada', 'a.example', now + DAY)).toMatchObject({ created: true });
    expect(rows(env, 'SELECT * FROM removed_sites')).toEqual([]);
    await removeSite(env, 'ada', 'a.example', now);
    expect(await addSite(env, 'bob', 'a.example', now + (HOLD_DAYS + 1) * DAY)).toMatchObject({ created: true });
  });
  test('somebody who gets the same GitHub name later cannot take a held domain', async () => {
    const env = openEnv({}, { 'a.example': 'ada' });
    env.DB.db.query("INSERT INTO people VALUES ('ada', 7)").run();
    await removeSite(env, 'ada', 'a.example');
    env.DB.db.query("UPDATE people SET github_id = 8 WHERE login = 'ada'").run();
    expect((await addSite(env, 'ada', 'a.example')).code).toBe('site_held');
  });
  test('removing is no way around the limits: ten different websites in three months', async () => {
    const env = openEnv();
    const now = Date.now();
    for (let i = 0; i < 10; i++) {
      expect((await addSite(env, 'ada', `s${i}.example`, now)).created).toBe(true);
      await removeSite(env, 'ada', `s${i}.example`, now);
    }
    expect(await addSite(env, 'ada', 's10.example', now)).toMatchObject({ status: 403, code: 'domain_limit' });
    expect((await addSite(env, 'ada', 's3.example', now)).created).toBe(true);
    expect((await addSite(env, 'ada', 's10.example', now + 96 * DAY)).created).toBe(true);
  });
  test('the daily sweep takes the clicks that were left, not those of a site that was added again', async () => {
    const env = openEnv({}, { 'back.example': 'ada' });
    const now = Date.now();
    env.DB.db.query("INSERT INTO removed_sites VALUES ('gone.example', 'x', ?1), ('back.example', 'x', ?1), ('old.example', 'x', ?2)").run(now, now - 101 * DAY);
    const day = new Date(now).toISOString().slice(0, 10);
    for (const s of ['gone.example', 'back.example']) env.DB.db.query("INSERT INTO clicks (site, day, page, dev, x, y, kind) VALUES (?, ?, '/', 'mobile', 1, 1, 'ctl')").run(s, day);
    await dropOldClicks(env, now);
    expect(rows(env, 'SELECT site FROM clicks')).toEqual([{ site: 'back.example' }]);
    expect(rows(env, 'SELECT domain FROM removed_sites ORDER BY domain').map((r) => r.domain)).toEqual(['back.example', 'gone.example']);
  });
});

describe('daily limits of the beacon', () => {
  const on = (site, body = {}, headers = {}) => beacon({ d: site, p: '/', ...body }, { origin: `https://${site}`, ...headers });
  test('one count for all websites of a person; a refused visit is a 204 and leaves the shared cap alone', async () => {
    const env = openEnv({ PERSON_EVENTS_PER_DAY: '3' }, { 'a.example': 'ada', 'b.example': 'ada', 'c.example': 'bob', 'flisk.sh': 'odykyi' });
    const now = Date.now();
    for (const [site, body] of [['a.example'], ['b.example', { e: 'event', n: 'job_added' }], ['a.example'], ['b.example'], ['a.example']]) expect((await handleBeacon(on(site, body), env, now)).status).toBe(204);
    expect(env.points).toHaveLength(3);
    expect(await cache.m.get(`https://cap.invalid/${new Date(now).toISOString().slice(0, 10)}`)).toBe('3');
    await handleBeacon(on('c.example'), env, now);
    for (let i = 0; i < 5; i++) await handleBeacon(on('flisk.sh'), env, now);
    expect(env.points).toHaveLength(9);
    await handleBeacon(on('a.example'), env, now + DAY);
    expect(env.points).toHaveLength(10);
  });
  test('clicks and scrolls have their own, smaller count', async () => {
    const env = openEnv({ PERSON_CLICKS_PER_DAY: '5' }, { 'a.example': 'ada' });
    const clicks = { e: 'clicks', v: 'mobile', c: Array.from({ length: 3 }, () => ({ x: 0.5, y: 10, k: 'ctl', t: 'Go' })) };
    for (let i = 0; i < 3; i++) await handleBeacon(on('a.example', clicks), env);
    for (let i = 0; i < 4; i++) await handleBeacon(on('a.example', { e: 'scroll', v: 'mobile', m: 0.5 }), env);
    expect(rows(env, 'SELECT * FROM clicks')).toHaveLength(3);
    expect(rows(env, 'SELECT SUM(n) AS n FROM scrolls')[0].n).toBe(2);
    await handleBeacon(on('a.example'), env);
    expect(env.points).toHaveLength(1);
  });
  test('"0" stops counting for everyone off the list', async () => {
    const env = openEnv({ PERSON_EVENTS_PER_DAY: '0' }, { 'a.example': 'ada', 'flisk.sh': 'odykyi' });
    await handleBeacon(on('a.example'), env);
    await handleBeacon(on('flisk.sh'), env);
    expect(env.points).toHaveLength(1);
  });
  test('the list of sites is read again after a minute only for a site that is not on it', async () => {
    const env = openEnv();
    let reads = 0;
    const DB = { prepare: (sql) => { reads += 1; return env.DB.prepare(sql); } };
    const at = (ms, site) => knownSites({ ...env, DB }, 1e12 + ms, site);
    await at(0, 'flisk.sh'); await at(500_000, 'flisk.sh');
    expect(reads).toBe(1);
    env.DB.db.query("INSERT INTO sites (domain, owner, created) VALUES ('new.example', 'ada', 0)").run();
    expect((await at(500_001, 'new.example')).has('new.example')).toBe(true);
    await at(500_002, 'unknown.example');
    expect(reads).toBe(2);
  });
});

describe('what the install page says about your own visits', () => {
  const site = 'job-tracker-ada.app.flisk.si', elsewhere = 'ada.example';
  test('not counted in this browser; a phone counts on the same Wi-Fi, unless its owner is signed in there', async () => {
    const env = openEnv({}, { [site]: 'ada', [elsewhere]: 'ada' });
    const cookie = (await makeSession(env, 'ada')).split(';')[0];
    await as(env, 'ada', '/'); // the cabinet leaves today's mark
    const visit = async (d, headers) => { const before = env.points.length; await handleBeacon(beacon({ d, p: '/' }, { origin: `https://${d}`, ...headers }), env); return env.points.length - before; };
    expect(await visit(site, { cookie })).toBe(0); // the cookie comes along on *.flisk.si
    expect(await visit(elsewhere, {})).toBe(0); // elsewhere the mark: same address, same browser
    for (const d of [site, elsewhere]) expect(await visit(d, { 'user-agent': PHONE })).toBe(1); // same address (Wi-Fi), other browser
    expect(await visit(site, { 'user-agent': PHONE, cookie })).toBe(0);
    const html = installPage('ada', site);
    expect(html).toContain('Your own visits in this browser are not counted');
    expect(html).toContain('on your phone. It shows up here');
    expect(html).not.toContain('in another tab');
  });
  test('a classmate with the same address and browser who is signed in as themselves is a visitor', async () => {
    const env = openEnv({}, { [site]: 'ada' });
    await as(env, 'ada', '/');
    await handleBeacon(beacon({ d: site, p: '/' }, { origin: `https://${site}`, cookie: (await makeSession(env, 'bob')).split(';')[0] }), env);
    expect(env.points).toHaveLength(1);
  });
  test('the React tab has the script line and an event from a component', () => {
    const s = snippets(site);
    expect(s.react).toContain(`<script defer data-domain="${site}" src="${ORIGIN}/a.js"></script>`);
    expect(s.reactEvent).toContain("window.flisk && window.flisk('job_added')");
    expect(installPage('ada', site)).toContain('data-t="react">React (Vite)</a>');
  });
});

describe('daily limit of reads', () => {
  const stats = '/api/stats?site=a.example';
  const mine = (over) => openEnv(over, { 'a.example': 'ada', 'flisk.sh': 'odykyi' });
  test('counts queries, not answers from the cache, and says in words when it is over', async () => {
    const env = mine({ PERSON_READS_PER_DAY: '13' });
    const { token } = await createToken(env, 'ada', 'agent');
    expect((await as(env, 'ada', stats)).status).toBe(200);
    expect(queries).toBe(13); // totals 8, current visitors 1, lists 4
    const over = await as(env, 'ada', stats);
    expect(over.status).toBe(429);
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await over.json()).toMatchObject({ code: 'daily_limit', error: 'You reached the daily limit of 13 reads of your numbers. The count starts again at 00:00 UTC. Your visitors are still counted.' });
    for (const path of ['/api/clicks', '/api/heatmap', '/api/endowment', '/api/stuck', '/api/logs']) expect((await withKey(env, token, `${path}?site=a.example`)).status, path).toBe(429);
    for (const tool of ['site_stats', 'stuck_visitors', 'click_heatmap']) {
      const r = await mcp(env, token, tool, { site: 'a.example' });
      expect(r.isError, tool).toBe(true);
      expect(r.content[0].text).toContain('daily limit of 13 reads');
    }
    // The sites are still listed, with the reason.
    const list = await (await as(env, 'ada', '/api/sites')).json();
    expect(list).toMatchObject({ limit: true, sites: [{ domain: 'a.example' }] });
    expect(JSON.parse((await mcp(env, token, 'list_sites')).content[0].text).note).toContain('daily limit');
    expect(queries).toBe(13);
    // Flisk's own people go on.
    expect((await as(env, 'odykyi', '/api/stats?site=flisk.sh')).status).toBe(200);
  });
  test('requests at the same moment are all counted', async () => {
    const env = mine();
    const slow = { match: async (k) => { await Bun.sleep(2); return cache.match(k); }, put: async (k, r) => { await Bun.sleep(2); return cache.put(k, r); } };
    globalThis.caches = { default: slow };
    await Promise.all(Array.from({ length: 50 }, () => addReads(env, 'ada', 10)));
    await expect(checkReads(env, 'ada')).rejects.toThrow('daily limit of 500 reads');
  });
  test('a heatmap costs more when it reads many clicks: D1 counts each row', async () => {
    const env = mine();
    const used = () => Number(cache.m.get(`https://cap.invalid/${new Date().toISOString().slice(0, 10)}/reads/ada`) ?? 0);
    env.DB.db.query("INSERT INTO clicks (site, day, page, dev, x, y, kind) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) SELECT 'a.example', ?, '/', 'mobile', 1, 1, 'ctl' FROM n").run(new Date().toISOString().slice(0, 10));
    await as(env, 'ada', '/api/clicks?site=a.example');
    expect(used()).toBe(3 + 6); // three queries over 1,000 rows
    await as(env, 'ada', '/api/heatmap?site=a.example');
    expect(used()).toBe(9 + 7 + 12); // six of its seven queries go over them
  });
  test('rows that a query goes over count too when they do not match: old days, other pages', async () => {
    const env = mine(), D1 = env.DB;
    const used = () => Number(cache.m.get(`https://cap.invalid/${new Date().toISOString().slice(0, 10)}/reads/ada`) ?? 0);
    // As D1 answers: how many rows each query on the clicks went over.
    const says = (sql) => ({ bind: (...a) => ({ first: () => D1.prepare(sql).bind(...a).first(), run: () => D1.prepare(sql).bind(...a).run(), all: async () => ({ ...(await D1.prepare(sql).bind(...a).all()), meta: { rows_read: /FROM clicks/.test(sql) ? 45_000 : 0 } }) }) });
    env.DB = { prepare: (sql) => Object.assign(D1.prepare(sql), says(sql)) };
    await as(env, 'ada', '/api/clicks?site=a.example');
    expect(used()).toBe(3 + 270); // three queries
    cache.m.clear();
    await as(env, 'ada', '/api/heatmap?site=a.example');
    expect(used()).toBeGreaterThanOrEqual(7 + 540); // six queries
  });
  test('the sentence about dead clicks on the page of a site costs its rows as well', async () => {
    const env = mine();
    const used = () => Number(cache.m.get(`https://cap.invalid/${new Date().toISOString().slice(0, 10)}/reads/ada`) ?? 0);
    globalThis.fetch = async (url, init) => Response.json({ data: /blob1 AS k/.test(init.body) ? [{ k: '/', v: 1 }] : [] });
    env.DB.db.query("INSERT INTO clicks (site, day, page, dev, x, y, kind) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5000) SELECT 'a.example', ?, '/', 'mobile', 1, 1, 'ctl' FROM n").run(new Date().toISOString().slice(0, 10));
    await as(env, 'ada', '/api/stats?site=a.example&parts=insights');
    expect(used()).toBe(13 + 10); // thirteen SQL reads, and 5,000 rows
  });
  test('the heatmap of both devices reads only the days it was asked for', async () => {
    const env = mine();
    const asked = [];
    const D1 = env.DB;
    env.DB = { ...D1, prepare: (sql) => { asked.push(sql); return D1.prepare(sql); } };
    await as(env, 'ada', '/api/heatmap?site=a.example');
    const ofPage = asked.filter((sql) => /FROM clicks WHERE site = \? AND page = \?/.test(sql));
    expect(ofPage).toHaveLength(5);
    for (const sql of ofPage) expect(D1.db.query(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail).join(), sql).toContain('day>?');
  });
  test('when the cache refuses a call, the answer still comes and its reads still count', async () => {
    const env = mine({ PERSON_READS_PER_DAY: '9' });
    let calls = 0;
    // A request may make only so many calls: here the last ones, which write the count, are refused.
    const few = (f) => async (...a) => { calls += 1; if (calls > 14) throw new Error('Too many subrequests.'); return f(...a); };
    globalThis.caches = { default: { match: few(cache.match), put: few(cache.put) } };
    expect((await as(env, 'ada', stats)).status).toBe(200);
    expect(calls).toBeGreaterThan(14);
    calls = 0;
    expect((await as(env, 'ada', stats)).status).toBe(429);
  });
  test('an answer from the cache costs nothing; MCP and the heatmap count too', async () => {
    const env = mine();
    const used = () => Number(cache.m.get(`https://cap.invalid/${new Date().toISOString().slice(0, 10)}/reads/ada`) ?? 0);
    await as(env, 'ada', stats); await as(env, 'ada', stats);
    expect(used()).toBe(13);
    const { token } = await createToken(env, 'ada', 'agent');
    await mcp(env, token, 'click_heatmap', { site: 'a.example' });
    expect(used()).toBe(20);
  });
  test('all people off the list share a part of the reads', async () => {
    const env = mine({ OPEN_READS_PER_DAY: '10' });
    await addReads(env, 'bob', 10);
    await expect(checkReads(env, 'ada')).rejects.toThrow('Flisk Analytics reached its daily limit for showing numbers.');
    await checkReads(env, 'odykyi');
  });
  test('the pages show the words of the server', async () => {
    const { answer, why } = new Function(`${READ_JS};return {answer,why}`)();
    const said = await answer(Response.json({ error: 'You reached <it>.' }, { status: 429 })).catch((e) => e);
    expect(why(said, 'other')).toBe('You reached &#60;it&#62;.');
    expect(why(await answer(Response.json({ error: 'x' }, { status: 502 })).catch((e) => e), 'other')).toBe('other');
  });
});

describe("one person's rows do not grow into everyone's queries", () => {
  test('"Don\'t count me" rules go only into queries about that person\'s sites, and a person keeps ten', async () => {
    const env = openEnv({}, { 'a.example': 'ada', 'b.example': 'bob' });
    for (let i = 0; i < 12; i++) {
      const req = new Request(ORIGIN, { headers: { 'user-agent': UA } });
      req.cf = { country: 'NL', city: `City ${i}` };
      await hidePast(env, 'ada', req, 1e12 + i);
    }
    expect(rows(env, 'SELECT city FROM hidden_visits').map((r) => r.city)).not.toContain('City 1');
    expect(rows(env, 'SELECT * FROM hidden_visits')).toHaveLength(10);
    expect(await hiddenFilter(env, 1, "index1 = 'b.example'")).toBe('');
    expect(await hiddenFilter(env, 1, "index1 = 'a.example'")).toContain('City 11');
  });
  test('at most 20 marks a day', async () => {
    const env = openEnv();
    for (let i = 0; i < 25; i++) await markOwner(env, new Request(ORIGIN, { headers: { 'user-agent': `${UA} ${i}` } }), 'ada');
    expect(rows(env, 'SELECT * FROM owner_marks')).toHaveLength(20);
    expect(await isOwnVisit(env, new Request(ORIGIN), 'nothing.example')).toBe(false);
  });
});

describe('/new?domain=', () => {
  test('fills the field, cleaned, and nothing else gets into the page', async () => {
    const env = openEnv();
    const page = async (q) => (await as(env, 'ada', `/new?domain=${encodeURIComponent(q)}`)).text();
    expect(await page('https://www.My-App-ada.app.flisk.si/x?y=1')).toContain('name="domain" aria-label="Website domain" placeholder="flisk.sh" autocomplete="off" autofocus required value="my-app-ada.app.flisk.si">');
    const bad = await page('"><script>alert(1)</script>');
    expect(bad).toContain('autofocus required>');
    expect(bad).not.toContain('alert(1)');
  });
  test('survives the sign-in, and no other query does', async () => {
    const env = openEnv();
    const signedOut = await (await handle(new Request(`${ORIGIN}/new?domain=a.example&x=1`), env)).text();
    const link = /href="(\/auth\/start\?next=[^"]+)"/.exec(signedOut)[1];
    expect((await signIn(env, { login: 'ada' }, link)).headers.get('location')).toBe('/new?domain=a.example');
    for (const [want, got] of [['/new?domain=%22%3E', '/new'], ['/keys?domain=a.example', '/keys'], ['/data', '/data'], ['//evil.example?domain=a.example', '/'], ['/new?x=1', '/new'], [null, '/']]) expect(pageAfter(want), String(want)).toBe(got);
  });
});

describe('Delete my data', () => {
  const full = () => {
    const env = openEnv({}, { 'a.example': 'ada', 'b.example': 'bob' });
    const q = (sql) => env.DB.db.query(sql).run();
    for (const who of ['ada', 'bob']) {
      q(`INSERT INTO people VALUES ('${who}', ${who === 'ada' ? 7 : 8})`);
      q(`INSERT INTO tokens VALUES ('h${who}', '${who}', 'k', 1)`);
      q(`INSERT INTO hidden_visits VALUES ('${who}', 'NL', 'X', 'macOS', 1)`);
      q(`INSERT INTO owner_marks VALUES ('2099-01-01', 'm${who}', '${who}')`);
      q(`INSERT INTO clicks (site, day, page, dev, x, y, kind) VALUES ('${who === 'ada' ? 'a' : 'b'}.example', '2026-12-24', '/', 'mobile', 1, 1, 'ctl')`);
      q(`INSERT INTO scrolls VALUES ('${who === 'ada' ? 'a' : 'b'}.example', '2026-12-24', '/', 'mobile', 10, 1)`);
    }
    return env;
  };
  test('takes every row with the name, and nothing of anyone else', async () => {
    const env = full();
    const res = await as(env, 'ada', '/data', post({ name: 'Ada' }));
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toContain('Max-Age=0');
    expect(await res.text()).toContain('the visit records of a.example');
    const tables = rows(env, "SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
    const text = (t) => JSON.stringify(rows(env, `SELECT * FROM ${t}`));
    for (const t of tables) expect(text(t), t).not.toContain('ada');
    for (const t of ['sites', 'tokens', 'people', 'hidden_visits', 'owner_marks']) expect(text(t), t).toContain('bob');
    for (const t of ['clicks', 'scrolls']) expect(rows(env, `SELECT site FROM ${t}`)).toEqual([{ site: 'b.example' }]);
  });
  test('deleting is no way around the limits, and the person can come back to their website', async () => {
    const env = full();
    await as(env, 'ada', '/data', post({ name: 'ada' }));
    expect((await addSite(env, 'bob', 'a.example')).code).toBe('site_held');
    await signIn(env, { login: 'ada', id: 7, created_at: '2015-01-01T00:00:00Z' });
    expect((await addSite(env, 'ada', 'a.example')).created).toBe(true);
  });
  test('a browser that is still signed in after the deletion is no way around the limits either', async () => {
    const env = full();
    env.PERSON_DOMAINS = '2';
    await as(env, 'ada', '/data', post({ name: 'ada' }));
    // No new sign-in: the cookie of another browser is good for 7 days.
    await as(env, 'ada', '/'); // leaves a mark with the name
    expect((await as(env, 'ada', '/sites', post({ domain: 'a.example' }))).status).toBe(303);
    expect((await as(env, 'ada', '/sites', post({ domain: 'c.example' }))).status).toBe(303);
    await as(env, 'ada', '/data', post({ name: 'ada' }));
    const { install, error } = await (await as(env, 'ada', '/api/sites', { method: 'POST', body: '{"domain":"d.example"}' })).json();
    expect(install).toBeUndefined();
    expect(error).toContain('2 different websites');
    await as(env, 'ada', '/keys', post({ label: 'k' }));
    expect(rows(env, "SELECT github_id FROM people WHERE login = 'ada'")).toEqual([{ github_id: 7 }]);
  });
  test('needs the typed name, a sign-in within the hour, our own page, and a person', async () => {
    const env = full();
    expect((await as(env, 'ada', '/data', post({ name: 'bob' }))).status).toBe(400);
    expect((await as(env, 'ada', '/data', post({ name: 'ada' }), { at: Date.now() - 2 * 3600e3 })).status).toBe(403);
    // To GitHub, as this person: a press on login's list of accounts is not a new sign-in.
    expect(await (await as(env, 'ada', '/data', {}, { at: Date.now() - 2 * 3600e3 })).text()).toContain('href="/auth/start?again=1&amp;as=ada&amp;next=/data"');
    expect((await as(env, 'ada', '/data', { ...post({ name: 'ada' }), headers: { origin: 'https://evil.example' } })).status).toBe(403);
    const { token } = await createToken(env, 'ada', 'agent');
    expect(await (await withKey(env, token, '/data', post({ name: 'ada' }))).text()).toContain('Sign in with GitHub');
    expect((await as(env, 'odykyi', '/data', post({ name: 'odykyi' }))).status).toBe(403);
    expect(sitesOf(env, 'ada')).toEqual(['a.example']);
    const page = await (await as(env, 'ada', '/data', {}, { at: Date.now() - 2 * 3600e3 })).text();
    expect(page).toContain('Sign in again first');
    expect(page).toContain('1 of 3');
  });
});

test('migration 0007 makes the table that schema.sql has', () => {
  const shape = (sql) => { const db = new Database(':memory:'); db.exec(sql); return db.query("SELECT name, sql FROM sqlite_master WHERE tbl_name = 'removed_sites' ORDER BY name").all(); };
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  expect(shape(read('migrations/0007_removed_sites.sql'))).toEqual(shape(read('schema.sql')));
});

describe('the first screen of a person with no website (ADR 0031)', () => {
  const FREE = '/auth/start?utm_source=analytics&utm_medium=cta&utm_campaign=free-key';
  test('a newcomer lands on the first steps, not on the key page', async () => {
    const env = openEnv();
    expect((await signIn(env, { login: 'ada', id: 9 }, FREE)).headers.get('location')).toBe('/');
    const body = await (await as(env, 'ada', '/', {}, { id: 9 })).text();
    expect(body).toContain('See your first visitor');
    expect(body).toContain('action="/sites');
    expect(body).toContain('Make a key for my agent');
  });
  test('with a website: the free-key button still goes to /keys, and / is the list', async () => {
    const env = openEnv({}, { 'a.example': 'ada' });
    expect((await signIn(env, { login: 'ada', id: 9 }, FREE)).headers.get('location')).toBe('/keys');
    expect(await (await as(env, 'ada', '/', {}, { id: 9 })).text()).toContain('Your sites');
  });
});
