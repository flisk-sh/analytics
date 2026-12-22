// Sign-in through login.flisk.si. The cabinet is open to the logins in ALLOWED_LOGINS only.
import { fliskSession } from './flisk-session.js';

export const auth = fliskSession({ slug: 'analytics', days: 7 });

// The shared file needs the site's address. A copy that does not set it uses the address of the request.
export const siteOf = (env, request) => (env.PUBLIC_ORIGIN ? env : { ...env, PUBLIC_ORIGIN: new URL(request.url).origin });

export function allowed(env, login) {
  const list = String(env.ALLOWED_LOGINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(String(login || '').toLowerCase());
}
