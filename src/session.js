// Signed session cookie: "<login>.<GitHub id>.<expiry ms>.<hmac>". The session itself is not stored.
// A cookie from before the id was kept is "<login>.<expiry ms>.<hmac>" and stays good until it expires.
const enc = new TextEncoder();
const COOKIE = 'fa_sess';
const DAYS = 7;

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  let b64 = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_');
  // Base64url drops the padding. A loop, not /=+$/, which SonarCloud S5852 flags for backtracking.
  while (b64.endsWith('=')) b64 = b64.slice(0, -1);
  return b64;
}

const secretOf = (env) => env.SESSION_SECRET || '';

export async function makeSession(env, login, now = Date.now(), id = null) {
  const body = `${login}${id ? `.${id}` : ''}.${now + DAYS * 86400_000}`;
  const value = `${body}.${await hmac(secretOf(env), body)}`;
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}

export const clearSession = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function readSession(env, request, now = Date.now()) {
  if (!secretOf(env)) return null;
  const raw = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(request.headers.get('cookie') || '')?.[1];
  if (!raw) return null;
  const at = raw.lastIndexOf('.');
  const body = raw.slice(0, at);
  const sig = raw.slice(at + 1);
  // A GitHub login has no dot, so a second dot can only be the id's.
  const parts = body.split('.');
  const exp = Number(parts.pop());
  const id = parts.length > 1 ? Number(parts.pop()) : null;
  const login = parts.join('.');
  if (!login || !(exp > now)) return null;
  if ((await hmac(secretOf(env), body)) !== sig) return null;
  return id ? { login, id } : { login };
}

// Forms post only from our own pages.
export function sameOrigin(request, origin) {
  const o = request.headers.get('origin');
  if (o) return o === origin;
  const r = request.headers.get('referer');
  return !!r && r.startsWith(`${origin}/`);
}
