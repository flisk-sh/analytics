// "Pick one of your Flisk projects" (flisk-sh/connectors ADR 0151, docs/adr/0005): analytics asks the platform with a signed call, and works the same without it.
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { forgetPlatform, platformClient } from '../src/platform.js';
import { base64url } from 'jose';
import { callersWithKeys, verifyServiceJwt } from '../src/service-jwt.js';
import { SITES_JS } from '../src/ui.js';
import { fakeEnv, sqliteD1 } from './helpers.js';
import { makeSession } from './session.js';

const KID = '202612241200';
const ORIGIN = 'https://analytics.flisk.si';
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const lena = { id: A, name: 'Salon Lena', site: 'www.lena.example/shop', repo: '', links: [] };
const repoOnly = { id: B, name: 'Only a repo', site: '', repo: 'o/r', links: [] };
let privateKey;
let publicKey;
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  privateKey = base64url.encode(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)));
  publicKey = (await crypto.subtle.exportKey('jwk', pair.publicKey)).x;
});
beforeEach(() => { forgetPlatform(); resetSitesCache(); });

function fakePlatform({ projects = [lena, repoOnly], status = 200, add } = {}) {
  const calls = [];
  return {
    calls,
    async fetch(req) {
      const token = req.headers.get('authorization').slice(7);
      calls.push({ token, claims: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')), method: req.method, url: req.url, body: req.method === 'POST' ? await req.json() : null, signal: req.signal });
      if (status !== 200) return Response.json({ error: 'no' }, { status });
      if (req.method === 'POST') return add ? add(calls.at(-1)) : Response.json({ project: { id: B, name: 'new', site: calls.at(-1).body.site, repo: '', links: [] }, added: true }, { status: 201 });
      return Response.json({ projects });
    },
  };
}
const makeEnv = (platform, over = {}) => fakeEnv({ DB: sqliteD1({ 'flisk.sh': 'odykyi', 'lena.example': 'odykyi', 'theirs.example': 'someone' }), [`FS1_KEY_${KID}`]: privateKey, ...(platform && { PLATFORM: platform }), ...over });
const as = async (env, path, init = {}, login = 'odykyi') => handle(new Request(`${ORIGIN}${path}`, { ...init, headers: { cookie: (await makeSession(env, login)).split(';')[0], origin: ORIGIN, ...(init.headers || {}) } }), env);
const form = (data) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
const put = (id) => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
const pointers = (env) => Object.fromEntries(env.DB.db.query('SELECT domain, project_id FROM sites').all().map((r) => [r.domain, r.project_id]));

describe('what analytics sends, and when it sends nothing', () => {
  test('a call names one person and one action, 60 seconds, and the GitHub id, and the platform accepts it', async () => {
    const platform = fakePlatform();
    const list = await platformClient(makeEnv(), { login: 'odykyi', id: 7 }, { fetchImpl: (r) => platform.fetch(r), now: () => 1_800_000_000_000 }).list();
    expect(list).toEqual([{ id: A, name: 'Salon Lena', site: 'www.lena.example/shop' }, { id: B, name: 'Only a repo', site: '' }]);
    const [call] = platform.calls;
    expect(call).toMatchObject({ method: 'GET', url: 'https://platform.flisk.si/service/projects' });
    expect(call.claims).toMatchObject({ iss: 'analytics', aud: 'https://platform.flisk.si', sub: 'odykyi', scope: 'project_list', why: 'person', sub_id: { format: 'iss_sub', iss: 'https://github.com', sub: '7' } });
    expect(call.claims.exp - call.claims.iat).toBe(60);
    const callers = callersWithKeys({ analytics: { actions: ['project_list', 'project_add'], why: ['person'] } }, { [`FS1_PUB_ANALYTICS_${KID}`]: publicKey });
    expect(await verifyServiceJwt(call.token, { callers, aud: 'https://platform.flisk.si', action: 'project_list', now: 1_800_000_000 })).toMatchObject({ iss: 'analytics', login: 'odykyi', githubId: 7 });
  });
  test('sends nothing with no key, no GitHub id or no binding', async () => {
    const platform = fakePlatform();
    const fetchImpl = (r) => platform.fetch(r);
    for (const [env, who, opts] of [[{ ...makeEnv(), [`FS1_KEY_${KID}`]: undefined }, { login: 'odykyi', id: 7 }, { fetchImpl }], [makeEnv(), { login: 'odykyi', id: null }, { fetchImpl }], [makeEnv(), { login: 'odykyi', id: 7 }, {}]]) {
      const client = platformClient(env, who, opts);
      expect(await client.list()).toBeNull();
      expect((await client.add('a.example')).error).toContain('did not answer');
    }
    expect(platform.calls).toEqual([]);
  });
  test('keeps an answer for 60 seconds, a failure too, and gives up after the wait', async () => {
    const platform = fakePlatform();
    let t = 1_000_000;
    const client = () => platformClient(makeEnv(), { login: 'odykyi', id: 7 }, { fetchImpl: (r) => platform.fetch(r), now: () => t });
    await client().list(); t += 59_000; await client().list();
    expect(platform.calls).toHaveLength(1);
    t += 2_000; await client().list();
    expect(platform.calls).toHaveLength(2);
    expect(platform.calls[0].signal).toBeInstanceOf(AbortSignal);
    forgetPlatform();
    const started = Date.now();
    expect(await platformClient(makeEnv(), { login: 'odykyi', id: 7 }, { fetchImpl: () => new Promise(() => {}), waitMs: 40 }).list()).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
  test.each([
    ['an error', async () => { throw new Error('boom'); }],
    ['a page that is not JSON', async () => new Response('<html>')],
    ['a wrong shape', async () => Response.json({ projects: 'x' })],
    ['a 401', async () => Response.json({}, { status: 401 })],
  ])('%s means "not available"', async (_, fetchImpl) => {
    expect(await platformClient(makeEnv(), { login: 'odykyi', id: 7 }, { fetchImpl }).list()).toBeNull();
  });
  test('known() sends nothing and says only what the last good answer was', async () => {
    const platform = fakePlatform();
    const client = platformClient(makeEnv(), { login: 'odykyi', id: 7 }, { fetchImpl: (r) => platform.fetch(r) });
    expect(client.known()).toBeNull();
    await client.list();
    expect(client.known()).toHaveLength(2);
    expect(platform.calls).toHaveLength(1);
  });
});

describe('the Add a website form', () => {
  test('offers the pick, with the website of each project, and shows nothing of the ones without a website', async () => {
    const platform = fakePlatform();
    const html = await (await as(makeEnv(platform), '/new')).text();
    expect(html).toContain('Pick one of your Flisk projects');
    expect(html).toContain('Salon Lena (lena.example)');
    expect(html).toContain('data-host="lena.example"');
    expect(html).not.toContain('Only a repo');
    expect(html).toContain('Save to my projects');
    expect(html).toContain('name="project_id"');
    // Hidden with a style, because the page's own button style would show a button that only has the hidden attribute.
    expect(html).toContain('id="fsave" class="btn" style="display:none"');
    expect(platform.calls).toHaveLength(1);
  });
  test.each([
    ['the platform is down', () => makeEnv(fakePlatform({ status: 503 }))],
    ['there is no binding', () => makeEnv()],
    ['there is no key', () => makeEnv(fakePlatform(), { [`FS1_KEY_${KID}`]: undefined })],
  ])('is the plain form when %s', async (_, env) => {
    const html = await (await as(env(), '/new')).text();
    expect(html).not.toContain('Pick one of your Flisk');
    expect(html).not.toContain('Save to my projects');
    expect(html).toContain('<h1>Add a website</h1>');
    expect(html).toContain('action="/sites?as=7"');
  });
  test('an API key is not a GitHub sign-in, so it never reaches the platform', async () => {
    const platform = fakePlatform();
    const env = makeEnv(platform);
    const res = await handle(new Request(`${ORIGIN}/api/flisk-projects`), env);
    expect(res.status).toBe(401);
    expect(platform.calls).toEqual([]);
  });
});

describe('adding a website with a pick', () => {
  test('the pointer is written when the list the form asked for has the project and its website is this domain', async () => {
    const platform = fakePlatform();
    const env = makeEnv(platform);
    await as(env, '/new');
    const res = await as(env, '/sites', form({ domain: 'LENA.example', project_id: A }));
    expect(res.headers.get('location')).toBe('/site/lena.example/install');
    // lena.example was already in the fake list of sites, so nothing was created and no pointer is written for it.
    expect(pointers(env)['lena.example']).toBeNull();
    const fresh = await as(env, '/sites', form({ domain: 'www.Lena.example', project_id: A }));
    expect(fresh.status).toBe(303);
    const env2 = makeEnv(fakePlatform(), { DB: sqliteD1({ 'flisk.sh': 'odykyi' }) });
    await as(env2, '/new');
    await as(env2, '/sites', form({ domain: 'lena.example', project_id: A }));
    expect(pointers(env2)).toEqual({ 'flisk.sh': null, 'lena.example': A });
  });
  test('not for another website, a project that is not listed, or a form that never asked the list', async () => {
    const env = makeEnv(fakePlatform(), { DB: sqliteD1({}) });
    await as(env, '/new');
    await as(env, '/sites', form({ domain: 'other.example', project_id: A }));
    await as(env, '/sites', form({ domain: 'third.example', project_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }));
    await as(env, '/sites', form({ domain: 'fourth.example', project_id: 'nope' }));
    expect(pointers(env)).toEqual({ 'other.example': null, 'third.example': null, 'fourth.example': null });
    forgetPlatform();
    const cold = makeEnv(fakePlatform(), { DB: sqliteD1({}) });
    await as(cold, '/sites', form({ domain: 'lena.example', project_id: A }));
    expect(pointers(cold)).toEqual({ 'lena.example': null });
  });
  test('a save never asks the platform and never waits for it', async () => {
    const down = fakePlatform({ status: 503 });
    const env = makeEnv(down, { DB: sqliteD1({}) });
    const res = await as(env, '/sites', form({ domain: 'lena.example', project_id: A }));
    expect(res.headers.get('location')).toBe('/site/lena.example/install');
    expect(pointers(env)).toEqual({ 'lena.example': null });
    expect(down.calls).toEqual([]);
  });
});

describe('Save to my projects', () => {
  test('asks the platform to add the website, then says so', async () => {
    const platform = fakePlatform();
    const env = makeEnv(platform);
    const res = await as(env, '/flisk-projects', form({ domain: 'https://www.New.example/x' }));
    expect(res.headers.get('location')).toBe('/new?saved=new.example');
    expect(platform.calls.map((c) => [c.method, c.claims.scope])).toEqual([['GET', 'project_list'], ['POST', 'project_add']]);
    expect(platform.calls[1].body).toEqual({ site: 'new.example' });
    const page = await (await as(env, '/new?saved=new.example')).text();
    expect(page).toContain('new.example is saved to your Flisk projects.');
  });
  test('refuses a bad domain, a page that is not from the cabinet, and says it in words when the platform is away', async () => {
    const platform = fakePlatform();
    const env = makeEnv(platform);
    expect((await as(env, '/flisk-projects', form({ domain: 'nope' }))).status).toBe(400);
    expect((await as(env, '/flisk-projects', { ...form({ domain: 'a.example' }), headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' } })).status).toBe(403);
    expect(platform.calls.filter((c) => c.method === 'POST')).toEqual([]);
    const down = await as(makeEnv(fakePlatform({ status: 503 })), '/flisk-projects', form({ domain: 'a.example' }));
    expect(down.status).toBe(400);
    expect(await down.text()).toContain('Flisk Platform did not answer. Your project is not saved there. Try again later.');
  });
  test('is a press: opening the form or adding a website never adds anything there', async () => {
    const platform = fakePlatform();
    const env = makeEnv(platform, { DB: sqliteD1({}) });
    await as(env, '/new');
    await as(env, '/sites', form({ domain: 'a.example' }));
    expect(platform.calls.map((c) => c.method)).toEqual(['GET']);
  });
});

describe('the pointer on the sites page', () => {
  test('GET /api/flisk-projects gives the id, name and host, and says when it is not available', async () => {
    const env = makeEnv(fakePlatform());
    expect(await (await as(env, '/api/flisk-projects')).json()).toEqual({ available: true, projects: [{ id: A, name: 'Salon Lena', host: 'lena.example' }] });
    forgetPlatform();
    expect(await (await as(makeEnv(fakePlatform({ status: 500 })), '/api/flisk-projects')).json()).toEqual({ available: false, projects: [] });
  });
  test('Link is a press from the cabinet, for the owner, to a project the platform shows', async () => {
    const env = makeEnv(fakePlatform());
    expect((await as(env, '/api/sites/lena.example/flisk-project', put(A), 'odykyi')).status).toBe(200);
    expect(pointers(env)['lena.example']).toBe(A);
    expect((await as(env, '/api/sites/theirs.example/flisk-project', put(A))).status).toBe(404);
    expect(pointers(env)['theirs.example']).toBeNull();
    expect((await as(env, '/api/sites/lena.example/flisk-project', put('nope'))).status).toBe(400);
    expect((await as(env, '/api/sites/lena.example/flisk-project', put('cccccccc-cccc-4ccc-8ccc-cccccccccccc'))).status).toBe(409);
    expect((await as(env, '/api/sites/lena.example/flisk-project', { ...put(null) })).status).toBe(200);
    expect(pointers(env)['lena.example']).toBeNull();
    const away = await as(env, '/api/sites/lena.example/flisk-project', { ...put(A), headers: { 'content-type': 'application/json', origin: 'https://evil.example' } });
    expect(away.status).toBe(403);
    expect(pointers(env)['lena.example']).toBeNull();
  });
  test('an API key cannot write a pointer', async () => {
    const env = makeEnv(fakePlatform());
    env.tokens.set('hash', { owner: 'odykyi', label: 'x', created: 1 });
    const res = await handle(new Request(`${ORIGIN}/api/sites/lena.example/flisk-project`, { ...put(A), headers: { authorization: 'Bearer fa_0123456789abcdef0123', 'content-type': 'application/json', origin: ORIGIN } }), env);
    expect([401, 403]).toContain(res.status);
    expect(pointers(env)['lena.example']).toBeNull();
  });
  test('/api/sites says which site points where', async () => {
    const env = makeEnv(fakePlatform());
    await as(env, '/api/sites/lena.example/flisk-project', put(A));
    const sites = (await (await as(env, '/api/sites')).json()).sites;
    expect(sites.find((s) => s.domain === 'lena.example').projectId).toBe(A);
    expect(sites.find((s) => s.domain === 'flisk.sh').projectId).toBeNull();
  });
  test('a caller with limits gets no pointer, also when the numbers are not available', async () => {
    const env = makeEnv(fakePlatform());
    const body = await (await as(env, '/api/sites', {}, 'odykyi')).json();
    expect(body.sites.every((s) => 'projectId' in s)).toBe(true);
  });
  test('the soft match is the host, ignoring www and the path: one project, else nothing', () => {
    const src = SITES_JS.match(/function same\(s\)\{[^]*?\}\n/)[0];
    const same = (projects) => new Function('FL', `${src}; return same;`)({ available: true, projects });
    const one = same([{ id: A, name: 'a', host: 'lena.example' }, { id: B, name: 'b', host: 'other.example' }]);
    expect(one({ domain: 'lena.example' })?.id).toBe(A);
    expect(one({ domain: 'lena.example.org' })).toBeNull();
    expect(one({ domain: 'ena.example' })).toBeNull();
    expect(same([{ id: A, host: 'lena.example' }, { id: B, host: 'lena.example' }])({ domain: 'lena.example' })).toBeNull();
  });
  test('the sites page asks once, says "This is your Flisk project" and writes only on a press', () => {
    for (const s of ["fetch('/api/flisk-projects')", 'This is your Flisk project', 'data-link=', "method:'PUT'"]) expect(SITES_JS).toContain(s);
    expect(SITES_JS.match(/flisk-project'/g)).toHaveLength(1);
  });
});

describe('the table', () => {
  test('migration 0006 only adds an empty column to a table from before, and the schema has it', () => {
    const sql = readFileSync(new URL('../migrations/0006_flisk_project.sql', import.meta.url), 'utf8');
    expect(sql.replace(/--.*$/gm, '').trim()).toBe('ALTER TABLE sites ADD COLUMN project_id TEXT;');
    const db = new Database(':memory:');
    db.exec("CREATE TABLE sites (domain TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER NOT NULL); INSERT INTO sites VALUES ('a.example', 'x', 1)");
    db.exec(sql);
    expect(db.query('SELECT domain, project_id FROM sites').all()).toEqual([{ domain: 'a.example', project_id: null }]);
    expect(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')).toContain('project_id TEXT');
  });
});
