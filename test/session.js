// Signed-in people for the tests: a session cookie, and the whole way through login.flisk.si with a token of a test key.
import { auth } from '../src/auth.js';
import { handle } from '../src/index.js';

const ORIGIN = 'https://analytics.flisk.si';
const b64u = (b) => Buffer.from(b).toString('base64url');
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const LOGIN_PUBLIC_KEY = b64u(await crypto.subtle.exportKey('raw', keys.publicKey));

export const makeSession = (env, login, now = Date.now(), id = 7) => auth.cookie(env, { login, id }, now);
export const readSession = (env, cookie) => auth.read(new Request(ORIGIN, { headers: { cookie: cookie.split(';')[0] } }), env);
export const sessionCookie = (res) => res.headers.getSetCookie().find((c) => c.startsWith('__Host-flisk_analytics='));

/** From /auth/login to login.flisk.si and back. user: { login, id, created_at }. */
export async function signIn(env, user = {}, path = '/auth/login') {
  const start = await handle(new Request(ORIGIN + path), env);
  const back = new URL(new URL(start.headers.get('location')).searchParams.get('return'));
  const payload = b64u(JSON.stringify({ login: 'odykyi', id: 7, ...user, aud: ORIGIN, exp: Date.now() / 1000 + 60 }));
  back.searchParams.set('flisk_token', `${payload}.${b64u(await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(payload)))}`);
  return handle(new Request(back, { headers: { cookie: start.headers.get('set-cookie').split(';')[0] } }), { ...env, LOGIN_PUBLIC_KEY });
}
