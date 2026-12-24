// Sign-in through login.flisk.si. ALLOWED_LOGINS are Flisk's own people. With OPEN_SIGN_IN = "1" everyone else who signs in with
// GitHub gets in too, with the limits of src/limits.js (docs/adr/0006-sign-in-is-open-with-limits.md).
import { fliskSession } from './flisk-session.js';

export const auth = fliskSession({ slug: 'analytics', days: 7 });

// The shared file needs the site's address. A copy that does not set it uses the address of the request.
export const siteOf = (env, request) => (env.PUBLIC_ORIGIN ? env : { ...env, PUBLIC_ORIGIN: new URL(request.url).origin });

export const isOpen = (env) => env.OPEN_SIGN_IN === '1';

export function onList(env, login) {
  const list = String(env.ALLOWED_LOGINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(String(login || '').toLowerCase());
}

export const allowed = (env, login) => onList(env, login) || (isOpen(env) && Boolean(login));
