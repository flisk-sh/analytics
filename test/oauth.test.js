import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { ACCESS_MS, REFRESH_MS, REUSE_MS, oauthLogin, oauthResponse } from '../src/oauth.js';
import { makeSession } from '../src/session.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const ORIGIN = 'https://analytics.flisk.si';
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER))).toString('base64url');

const setup = (over = {}) => fakeEnv({ DB: sqliteD1(), ...over });
const cookie = async (env, login = 'odykyi') => (await makeSession(env, login)).split(';')[0];
const post = (path, body, headers = {}) => new Request(ORIGIN + path, { method: 'POST', body, headers });
const register = (env, uris) => handle(post('/oauth/register', JSON.stringify({ redirect_uris: uris, client_name: 'x' })), env);
const clientOf = async (env, uris = [CLAUDE]) => (await (await register(env, uris)).json()).client_id;
const ask = (client, over = {}) => new URLSearchParams({ client_id: client, redirect_uri: CLAUDE, response_type: 'code', code_challenge: CHALLENGE, code_challenge_method: 'S256', state: 'st', resource: `${ORIGIN}/mcp`, ...over });
const answer = async (env, params, value = 'allow', headers = {}) => {
  const body = new URLSearchParams(params);
  body.append('answer', value);
  return handle(post('/oauth/authorize', body, { origin: ORIGIN, cookie: await cookie(env), ...headers }), env);
};
const codeOf = async (env, client, over) => new URL((await answer(env, ask(client, over))).headers.get('location')).searchParams.get('code');
const html = (body, status = 200) => new Response(body, { status });
const tokenAt = (env, fields, now = Date.now()) => oauthResponse(post('/oauth/token', new URLSearchParams(fields)), env, new URL(`${ORIGIN}/oauth/token`), html, now);
const swap = (env, client, code, over = {}, now) => tokenAt(env, { grant_type: 'authorization_code', client_id: client, code, redirect_uri: CLAUDE, code_verifier: VERIFIER, ...over }, now);
const refresh = (env, client, token, now) => tokenAt(env, { grant_type: 'refresh_token', client_id: client, refresh_token: token }, now);
const bearer = (token) => new Request(`${ORIGIN}/mcp`, { headers: { authorization: `Bearer ${token}` } });
const mcp = (env, token) => handle(post('/mcp', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), token ? { authorization: `Bearer ${token}` } : {}), env);

test('a client finds its way from the 401 to the sign-in addresses', async () => {
  const env = setup();
  const refused = await mcp(env);
  expect(refused.status).toBe(401);
  const at = /resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate'))[1];
  const resource = await (await handle(new Request(at), env)).json();
  expect(resource.resource).toBe(`${ORIGIN}/mcp`);
  const server = await (await handle(new Request(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`), env)).json();
  expect(server.issuer).toBe(ORIGIN);
  expect(server.code_challenge_methods_supported).toEqual(['S256']);
  expect(server.registration_endpoint).toBe(`${ORIGIN}/oauth/register`);
});

test('register, allow, exchange: the token works on /mcp and not on /api', async () => {
  const env = setup();
  const client = await clientOf(env);
  const res = await answer(env, ask(client));
  const back = new URL(res.headers.get('location'));
  expect(back.origin + back.pathname).toBe(CLAUDE);
  expect(back.searchParams.get('state')).toBe('st');
  expect(back.searchParams.get('iss')).toBe(ORIGIN);
  const got = await (await swap(env, client, back.searchParams.get('code'))).json();
  expect(got.token_type).toBe('Bearer');
  expect((await mcp(env, got.access_token)).status).toBe(200);
  expect((await handle(new Request(`${ORIGIN}/api/sites`, { headers: { authorization: `Bearer ${got.access_token}` } }), env)).status).toBe(401);
  expect((await mcp(env, got.refresh_token)).status).toBe(401);
  const stored = JSON.stringify(env.DB.db.query('SELECT * FROM oauth_tokens').all());
  expect(stored).not.toContain(got.access_token);
  expect(stored).not.toContain(got.refresh_token);
});

test('only Claude and this computer can register', async () => {
  const env = setup();
  for (const bad of ['https://evil.example/cb', 'https://claude.ai.evil.example/api/mcp/auth_callback', 'https://claude.ai/other', 'http://localhost.evil.example/callback', 'http://localhost@evil.example/', 'javascript:alert(1)']) {
    expect((await register(env, [CLAUDE, bad])).status).toBe(400);
  }
  for (const body of [[], undefined, 'x']) expect((await register(env, body)).status).toBe(400);
  expect((await register(env, ['http://localhost:3118/callback'])).status).toBe(201);
});

test('a made-up client or another redirect address is never redirected to', async () => {
  const env = setup();
  const client = await clientOf(env);
  const forged = `${Buffer.from(JSON.stringify(['https://evil.example/cb'])).toString('base64url')}.${client.split('.')[1]}`;
  for (const params of [ask(forged, { redirect_uri: 'https://evil.example/cb' }), ask(client, { redirect_uri: 'https://evil.example/cb' }), ask('nope'), ask(client, { redirect_uri: 'http://localhost:1/callback' })]) {
    const res = await answer(env, params);
    expect(res.status).toBe(400);
    expect(res.headers.get('location')).toBeNull();
  }
});

test('an app on this computer may come back on another port', async () => {
  const env = setup();
  const client = await clientOf(env, ['http://localhost/callback']);
  const redirect_uri = 'http://localhost:50123/callback';
  const code = await codeOf(env, client, { redirect_uri });
  expect((await swap(env, client, code, { redirect_uri })).status).toBe(200);
  expect((await answer(env, ask(client, { redirect_uri: 'http://localhost:50123/other' }))).status).toBe(400);
});

test('PKCE with S256 is required, and another resource is refused', async () => {
  const env = setup();
  const client = await clientOf(env);
  for (const [over, error] of [[{ code_challenge: '' }, 'invalid_request'], [{ code_challenge_method: 'plain' }, 'invalid_request'], [{ response_type: 'token' }, 'unsupported_response_type'], [{ resource: 'https://other.example/mcp' }, 'invalid_target']]) {
    const to = new URL((await answer(env, ask(client, over))).headers.get('location'));
    expect(to.searchParams.get('error')).toBe(error);
    expect(to.searchParams.get('code')).toBeNull();
  }
});

test('a code works once, for its own client, address and verifier, and for a minute', async () => {
  const env = setup();
  const client = await clientOf(env);
  const other = await clientOf(env, [CLAUDE, 'http://localhost/callback']);
  for (const over of [{ code_verifier: 'w'.repeat(43) }, { code_verifier: '' }, { redirect_uri: 'https://claude.com/api/mcp/auth_callback' }, { client_id: other }]) {
    const res = await swap(env, client, await codeOf(env, client), over);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_grant');
  }
  expect((await swap(env, client, await codeOf(env, client), {}, Date.now() + 61_000)).status).toBe(400);
  const code = await codeOf(env, client);
  expect((await swap(env, client, code)).status).toBe(200);
  expect((await swap(env, client, code)).status).toBe(400);
});

test('nobody is connected without pressing Allow on our own page, signed in', async () => {
  const env = setup();
  const client = await clientOf(env);
  expect((await answer(env, ask(client), 'allow', { origin: 'https://evil.example' })).status).toBe(403);
  expect((await answer(env, ask(client), 'allow', { cookie: '' })).status).toBe(401);
  expect((await answer(env, ask(client), 'allow', { cookie: await cookie(env, 'stranger') })).status).toBe(401);
  const denied = new URL((await answer(env, ask(client), 'deny')).headers.get('location'));
  expect(denied.searchParams.get('error')).toBe('access_denied');
  expect(env.DB.db.query('SELECT COUNT(*) AS n FROM oauth_codes').get().n).toBe(0);
});

test('the consent page names the app, cannot be framed, and a link cannot bring its own answer', async () => {
  const env = setup();
  const client = await clientOf(env);
  const res = await handle(new Request(`${ORIGIN}/oauth/authorize?${ask(client, { answer: 'allow', state: '"><script>x' })}`, { headers: { cookie: await cookie(env) } }), env);
  const page = await res.text();
  expect(res.status).toBe(200);
  expect(page).toContain('Connect Claude?');
  expect(page).toContain('claude.ai');
  expect(page).not.toContain('"><script>x');
  expect(page.match(/name="answer"/g)).toHaveLength(2);
  expect(page).not.toContain('type="hidden" name="answer"');
  expect(res.headers.get('x-frame-options')).toBe('DENY');
  expect(res.headers.get('content-security-policy')).toContain("form-action 'self' https://claude.ai;");
  expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
});

test('signed out, sign-in comes back to the consent page and to no other address', async () => {
  const env = setup();
  const query = ask(await clientOf(env));
  const res = await handle(new Request(`${ORIGIN}/oauth/authorize?${query}`), env);
  const to = res.headers.get('location');
  expect(to).toStartWith('/auth/login?next=');
  const nextOf = async (path) => decodeURIComponent(/fa_next=([^;]+)/.exec((await handle(new Request(ORIGIN + path), env)).headers.getSetCookie().join('\n'))[1]);
  expect(await nextOf(to)).toBe(`/oauth/authorize?${query}`);
  for (const bad of ['https://evil.example/oauth/authorize?x', '//evil.example', '/oauth/authorize/../x', '/oauth/authorize?a\r\nset-cookie:x']) {
    expect(await nextOf(`/auth/login?next=${encodeURIComponent(bad)}`)).toBe('/');
  }
});

test('access runs out after an hour; refresh gives a new pair', async () => {
  const env = setup();
  const client = await clientOf(env);
  const t0 = Date.now();
  const one = await (await swap(env, client, await codeOf(env, client), {}, t0)).json();
  expect(await oauthLogin(env, bearer(one.access_token), t0 + ACCESS_MS - 1)).toBe('odykyi');
  expect(await oauthLogin(env, bearer(one.access_token), t0 + ACCESS_MS)).toBe('');
  const two = await (await refresh(env, client, one.refresh_token, t0 + ACCESS_MS)).json();
  expect(two.refresh_token).not.toBe(one.refresh_token);
  expect(await oauthLogin(env, bearer(two.access_token), t0 + ACCESS_MS + 1)).toBe('odykyi');
  expect((await refresh(env, client, two.refresh_token, t0 + ACCESS_MS + REFRESH_MS)).status).toBe(400);
});

test('two refreshes at once both work; the same token much later ends the connection', async () => {
  const env = setup();
  const client = await clientOf(env);
  const t0 = Date.now();
  const one = await (await swap(env, client, await codeOf(env, client), {}, t0)).json();
  const two = await (await refresh(env, client, one.refresh_token, t0 + 1000)).json();
  expect((await refresh(env, client, one.refresh_token, t0 + 2000)).status).toBe(200);
  const replay = await refresh(env, client, one.refresh_token, t0 + 1001 + REUSE_MS);
  expect((await replay.json()).error).toBe('invalid_grant');
  expect(await oauthLogin(env, bearer(two.access_token), t0 + 1002 + REUSE_MS)).toBe('');
  expect((await refresh(env, client, two.refresh_token, t0 + 1003 + REUSE_MS)).status).toBe(400);
});

test('a login taken off the list loses access at once, and so does a disconnected app', async () => {
  const env = setup();
  const client = await clientOf(env);
  const got = await (await swap(env, client, await codeOf(env, client))).json();
  expect(await oauthLogin({ ...env, ALLOWED_LOGINS: 'someone' }, bearer(got.access_token))).toBe('');
  expect((await refresh({ ...env, ALLOWED_LOGINS: 'someone' }, client, got.refresh_token)).status).toBe(400);
  const headers = { cookie: await cookie(env), origin: ORIGIN };
  const page = await (await handle(new Request(`${ORIGIN}/tokens`, { headers }), env)).text();
  const id = /name="disconnect" value="([^"]+)"/.exec(page)[1];
  await handle(post('/tokens', new URLSearchParams({ disconnect: id }), headers), env);
  expect((await mcp(env, got.access_token)).status).toBe(401);
  expect((await refresh(env, client, got.refresh_token)).status).toBe(400);
});

test('wrong methods and grant types get a clear refusal', async () => {
  const env = setup();
  expect((await handle(new Request(`${ORIGIN}/oauth/token`), env)).status).toBe(405);
  expect((await (await tokenAt(env, { grant_type: 'password' })).json()).error).toBe('unsupported_grant_type');
  expect((await handle(post('/oauth/register', '{}'), setup({ SESSION_SECRET: '' }))).status).toBe(503);
});
