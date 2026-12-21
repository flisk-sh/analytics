// OAuth 2.1 for the MCP server, so claude.ai can add it as a connector (it cannot send a pasted key).
// Authorization code with PKCE (S256), public clients only, refresh tokens that change on every use.
// The person signs in with GitHub as on the rest of the site (ALLOWED_LOGINS) and presses Allow once per app.
// A token works on /mcp only. Only hashes are stored. Codes and tokens can be sent to REDIRECTS and nowhere else.
import { allowed } from './auth.js';
import { hmac, readSession, sameOrigin } from './session.js';
import { sha } from './tokens.js';
import { consentPage, messagePage } from './ui.js';

const CODE_MS = 60_000;
export const ACCESS_MS = 3600_000;
export const REFRESH_MS = 90 * 86400_000;
// Two requests can refresh at the same moment. After this, a refresh token used twice is a stolen one.
export const REUSE_MS = 60_000;
const MAX_BODY = 8192;

const HOSTED = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[\w/-]{0,60})$/;
const redirectOk = (uri) => HOSTED.includes(uri) || LOOPBACK.test(uri);
// An app on this computer listens on another port each time (RFC 8252), so the port is not compared.
const noPort = (uri) => uri.replace(LOOPBACK, 'http://$1$3');
const sameRedirect = (a, b) => a === b || (LOOPBACK.test(a) && LOOPBACK.test(b) && noPort(a) === noPort(b));
// What the consent form carries over from the link. Nothing else, so a link cannot bring its own answer.
const FIELDS = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state', 'resource'];
const appName = (uri) => (HOSTED.includes(uri) ? 'Claude' : 'An app on this computer');

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = (prefix) => prefix + b64(crypto.getRandomValues(new Uint8Array(32)));
const s256 = async (s) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const oauthError = (error, description, status = 400) => json(status, { error, error_description: description });

const issuerOf = (env, url) => env.PUBLIC_ORIGIN || url.origin;
export const challengeHeader = (origin) => `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`;

function metadata(path, origin) {
  if (path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/mcp') {
    return { resource: `${origin}/mcp`, authorization_servers: [origin], bearer_methods_supported: ['header'], resource_name: 'Flisk Analytics' };
  }
  if (path === '/.well-known/oauth-authorization-server' || path === '/.well-known/oauth-authorization-server/mcp') {
    return {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
    };
  }
  return null;
}

// Anyone may register, so nothing is written: the client id is its redirect addresses, signed.
const clientSig = (env, body) => hmac(env.SESSION_SECRET, `oauth-client:${body}`);

async function register(request, env) {
  const text = await request.text();
  let asked;
  try { asked = text.length <= MAX_BODY ? JSON.parse(text) : null; } catch { asked = null; }
  const uris = asked?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every((u) => typeof u === 'string' && redirectOk(u))) {
    return oauthError('invalid_redirect_uri', 'Only Claude and apps on your own computer (http://localhost) can connect.');
  }
  const body = b64(new TextEncoder().encode(JSON.stringify(uris)));
  return json(201, {
    client_id: `${body}.${await clientSig(env, body)}`,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  });
}

// The redirect addresses a client id was made for, or null when this Worker did not sign it.
async function clientRedirects(env, id) {
  const [body, sig, more] = String(id || '').split('.');
  if (!body || !sig || more !== undefined || (await clientSig(env, body)) !== sig) return null;
  return JSON.parse(atob(body.replaceAll('-', '+').replaceAll('_', '/')));
}

// The request behind the consent page. `page` is shown when there is no address that is safe to send an error to.
async function readAuthorize(env, params, origin) {
  const get = (k) => params.get(k) || '';
  const client = get('client_id');
  const redirect = get('redirect_uri');
  const known = await clientRedirects(env, client);
  if (!known || !redirectOk(redirect) || !known.some((u) => sameRedirect(u, redirect))) return { page: 'This app is not known here. Remove the connector and add it again.' };
  const req = { client, redirect, state: get('state').slice(0, 1000), challenge: get('code_challenge') };
  const resource = get('resource');
  if (get('response_type') !== 'code') return { ...req, error: 'unsupported_response_type' };
  if (get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(req.challenge)) return { ...req, error: 'invalid_request' };
  if (resource && resource !== `${origin}/mcp` && resource !== origin && resource !== `${origin}/`) return { ...req, error: 'invalid_target' };
  return req;
}

function backToApp(req, origin, values) {
  const to = new URL(req.redirect);
  for (const [k, v] of Object.entries(values)) to.searchParams.set(k, v);
  if (req.state) to.searchParams.set('state', req.state);
  to.searchParams.set('iss', origin);
  return new Response(null, { status: 303, headers: { location: to.href, 'cache-control': 'no-store' } });
}

async function authorize(request, env, url, html) {
  const origin = issuerOf(env, url);
  const post = request.method === 'POST';
  if (post && !sameOrigin(request, origin)) return html(messagePage('Not allowed', 'Connect apps from the page that opens for it.'), 403);
  const params = post ? await request.formData().catch(() => new FormData()) : url.searchParams;
  const req = await readAuthorize(env, params, origin);
  if (req.page) return html(messagePage('Cannot connect', req.page), 400);
  if (req.error) return backToApp(req, origin, { error: req.error });
  const session = await readSession(env, request);
  if (!session || !allowed(env, session.login)) {
    if (post) return html(messagePage('Signed out', 'Start again from the app you are connecting.'), 401);
    return new Response(null, { status: 303, headers: { location: `/auth/login?next=${encodeURIComponent(url.pathname + url.search)}`, 'cache-control': 'no-store' } });
  }
  const app = appName(req.redirect);
  if (!post) {
    const page = html(consentPage(session.login, { app, host: new URL(req.redirect).host, params: FIELDS.map((k) => [k, params.get(k) || '']) }));
    // Browsers apply form-action to the redirect after the form too, so the one address it goes to is named.
    const csp = page.headers.get('content-security-policy');
    page.headers.set('content-security-policy', csp.replace("form-action 'self'", `form-action 'self' ${new URL(req.redirect).origin}`).replace("frame-ancestors 'self'", "frame-ancestors 'none'"));
    page.headers.set('x-frame-options', 'DENY');
    return page;
  }
  if (params.get('answer') !== 'allow') return backToApp(req, origin, { error: 'access_denied' });
  const code = random('fc_');
  const now = Date.now();
  await env.DB.prepare('DELETE FROM oauth_codes WHERE expires < ?').bind(now).run();
  await env.DB.prepare('INSERT INTO oauth_codes (hash, owner, app, client, redirect, challenge, expires) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha(code), session.login, app, await sha(req.client), req.redirect, req.challenge, now + CODE_MS).run();
  return backToApp(req, origin, { code });
}

async function issue(env, { grant, owner, app, client }, now) {
  const access = random('fo_');
  const refresh = random('fr_');
  const add = env.DB.prepare('INSERT INTO oauth_tokens (hash, kind, grant_id, owner, app, client, created, expires, used) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth_tokens WHERE expires < ?').bind(now),
    add.bind(await sha(access), 'access', grant, owner, app, client, now, now + ACCESS_MS),
    add.bind(await sha(refresh), 'refresh', grant, owner, app, client, now, now + REFRESH_MS),
  ]);
  return json(200, { access_token: access, token_type: 'Bearer', expires_in: ACCESS_MS / 1000, refresh_token: refresh });
}

async function exchangeCode(env, get, now) {
  // Deleted as it is read, so a code works once whatever happens next.
  const row = await env.DB.prepare('DELETE FROM oauth_codes WHERE hash = ? RETURNING owner, app, client, redirect, challenge, expires').bind(await sha(get('code'))).first();
  const good = row && row.expires > now && row.client === (await sha(get('client_id'))) && row.redirect === get('redirect_uri')
    && /^[\w.~-]{43,128}$/.test(get('code_verifier')) && row.challenge === (await s256(get('code_verifier'))) && allowed(env, row.owner);
  if (!good) return oauthError('invalid_grant', 'The code is wrong, used or expired. Connect again.');
  return issue(env, { grant: crypto.randomUUID(), owner: row.owner, app: row.app, client: row.client }, now);
}

async function exchangeRefresh(env, get, now) {
  const hash = await sha(get('refresh_token'));
  const row = await env.DB.prepare("SELECT grant_id, owner, app, client, expires FROM oauth_tokens WHERE hash = ? AND kind = 'refresh'").bind(hash).first();
  const refused = () => oauthError('invalid_grant', 'The refresh token is not valid any more. Connect again.');
  if (!row || row.expires <= now || row.client !== (await sha(get('client_id'))) || !allowed(env, row.owner)) return refused();
  const first = await env.DB.prepare('UPDATE oauth_tokens SET used = ? WHERE hash = ? AND used = 0').bind(now, hash).run();
  if (!first.meta.changes) {
    const again = await env.DB.prepare('SELECT used FROM oauth_tokens WHERE hash = ?').bind(hash).first();
    if (!again) return refused();
    if (now - again.used > REUSE_MS) {
      await env.DB.prepare('DELETE FROM oauth_tokens WHERE grant_id = ?').bind(row.grant_id).run();
      return refused();
    }
  }
  return issue(env, { grant: row.grant_id, owner: row.owner, app: row.app, client: row.client }, now);
}

async function token(request, env, now) {
  const text = await request.text();
  const form = new URLSearchParams(text.length <= MAX_BODY ? text : '');
  const get = (k) => form.get(k) || '';
  if (get('grant_type') === 'authorization_code') return exchangeCode(env, get, now);
  if (get('grant_type') === 'refresh_token') return exchangeRefresh(env, get, now);
  return oauthError('unsupported_grant_type', 'Use authorization_code or refresh_token.');
}

const ROUTES = { '/oauth/authorize': ['GET', 'POST'], '/oauth/register': ['POST'], '/oauth/token': ['POST'] };

// The answer for an OAuth address, or null for any other path. html: index.js's page response, with its headers.
export async function oauthResponse(request, env, url, html, now = Date.now()) {
  const path = url.pathname;
  const meta = metadata(path, issuerOf(env, url));
  if (meta) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    return json(200, meta, { 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' });
  }
  if (!Object.hasOwn(ROUTES, path)) return null;
  if (!ROUTES[path].includes(request.method)) return new Response(null, { status: 405, headers: { allow: ROUTES[path].join(', ') } });
  if (!env.SESSION_SECRET) return oauthError('temporarily_unavailable', 'This site is not set up for sign-in yet.', 503);
  if (path === '/oauth/register') return register(request, env);
  if (path === '/oauth/token') return token(request, env, now);
  return authorize(request, env, url, html);
}

// The login behind an OAuth access token, or ''. Called for /mcp only.
export async function oauthLogin(env, request, now = Date.now()) {
  const m = /^Bearer (fo_[\w-]{43})$/.exec(request.headers.get('authorization') || '');
  if (!m) return '';
  const row = await env.DB.prepare("SELECT owner, expires FROM oauth_tokens WHERE hash = ? AND kind = 'access'").bind(await sha(m[1])).first();
  return row && row.expires > now && allowed(env, row.owner) ? row.owner : '';
}

export async function listApps(env, login, now = Date.now()) {
  const { results } = await env.DB.prepare("SELECT grant_id AS id, app, MIN(created) AS created FROM oauth_tokens WHERE owner = ? AND kind = 'refresh' AND expires > ? GROUP BY grant_id, app ORDER BY created DESC").bind(login, now).all();
  return results || [];
}

export async function disconnectApp(env, login, id) {
  await env.DB.prepare('DELETE FROM oauth_tokens WHERE owner = ? AND grant_id = ?').bind(login, id).run();
}
