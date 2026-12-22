import { beforeAll, expect, test } from 'bun:test';
import { base64url } from 'jose';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { signServiceJwt } from '../src/service-jwt.js';
import { fakeEnv } from './helpers.js';

const KID = '202612220000';
const AUD = 'https://analytics.flisk.si';
let privateKey;
let env;

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  privateKey = base64url.encode(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)));
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  env = fakeEnv({ [`FS1_PUB_CONNECTORS_${KID}`]: jwk.x });
});

const now = () => Math.floor(Date.now() / 1000);
const token = (over = {}) => signServiceJwt({ iss: 'connectors', kid: KID, aud: AUD, login: 'odykyi', action: 'list_sites', why: 'approved', ...over }, privateKey, now());
const call = async (path, { method = 'GET', body, jwt, headers = {} } = {}) => {
  resetSitesCache();
  const h = { ...headers };
  if (jwt) h.authorization = `Bearer ${jwt}`;
  return handle(new Request(`${AUD}${path}`, { method, headers: h, body }), env);
};

test('a gateway token for install_snippet is accepted for its person', async () => {
  const r = await call('/api/install?site=flisk.sh', { jwt: await token({ action: 'install_snippet' }) });
  expect(r.status).toBe(200);
});

test('a person who is not on ALLOWED_LOGINS is refused', async () => {
  expect((await call('/api/sites', { jwt: await token({ login: 'stranger' }) })).status).toBe(403);
});

test('a token for one action does not open another route', async () => {
  expect((await call('/api/stuck', { jwt: await token({ action: 'list_sites' }) })).status).toBe(401);
});

test('why person and an unknown caller are refused', async () => {
  expect((await call('/api/sites', { jwt: await token({ why: 'person' }) })).status).toBe(401);
  expect((await call('/api/sites', { jwt: await token({ iss: 'chat' }) })).status).toBe(401);
});

test('a token for another service, a browser request and a changed token are refused', async () => {
  expect((await call('/api/sites', { jwt: await token({ aud: 'https://fleet.flisk.si' }) })).status).toBe(401);
  expect((await call('/api/sites', { jwt: await token(), headers: { origin: 'https://evil.example' } })).status).toBe(401);
  expect((await call('/api/sites', { jwt: `${await token()}x` })).status).toBe(401);
});

test('no service token opens /mcp, /api/logs or the cabinet', async () => {
  const jwt = await token();
  expect((await call('/mcp', { method: 'POST', body: '{}', jwt })).status).toBe(401);
  expect((await call('/api/logs?site=flisk.sh', { jwt })).status).toBe(401);
});

test('the person still sees only their own sites', async () => {
  env.sites.set('theirs.example', 'someone');
  const jwt = await token({ action: 'install_snippet' });
  expect((await call('/api/install?site=theirs.example', { jwt })).status).toBe(404);
  expect((await call('/api/install?site=flisk.sh', { jwt })).status).toBe(200);
});

test('add_site adds a site for the person and refuses one that belongs to someone else', async () => {
  const jwt = await token({ action: 'add_site' });
  const ok = await call('/api/sites', { method: 'POST', jwt, body: JSON.stringify({ domain: 'new.example' }) });
  expect(ok.status).toBe(200);
  expect((await ok.json()).created).toBe(true);
  expect(env.sites.get('new.example')).toBe('odykyi');
  const taken = await call('/api/sites', { method: 'POST', jwt, body: JSON.stringify({ domain: 'theirs.example' }) });
  expect(taken.status).toBe(409);
});

test('GET /fs1/check answers 204 for a good test token and 401 for none', async () => {
  const check = await signServiceJwt({ iss: 'connectors', kid: KID, aud: AUD, login: 'odykyi', action: 'check', why: 'cleanup' }, privateKey, now());
  expect((await call('/fs1/check', { jwt: check })).status).toBe(204);
  expect((await call('/fs1/check')).status).toBe(401);
});

test('a token with another GitHub id than the one stored for the name is refused', async () => {
  const db = env.DB;
  env.DB = { prepare: (sql) => (/FROM people/.test(sql) ? { bind: () => ({ first: async () => ({ github_id: 7 }) }) } : db.prepare(sql)) };
  try {
    const path = '/api/install?site=flisk.sh';
    expect((await call(path, { jwt: await token({ action: 'install_snippet', githubId: 7 }) })).status).toBe(200);
    expect((await call(path, { jwt: await token({ action: 'install_snippet', githubId: 8 }) })).status).toBe(403);
  } finally {
    env.DB = db;
  }
});
