// "Don't count me" (docs/adr/0004-dont-count-me-is-a-cookie-the-server-sets.md): a cookie a person asks for, one per domain.
import { onList } from './auth.js';
import { countryName, parseUa } from './ingest.js';
import { resetHiddenCache } from './stats.js';

export const IGNORE = 'fa_ignore';
export const isIgnored = (request) => /(?:^|;\s*)fa_ignore=1(?:;|$)/.test(request.headers.get('cookie') || '');

// On flisk.si the cookie covers every subdomain, so the beacons of all *.flisk.si sites carry it.
export function ignoreCookie(request, on) {
  const host = new URL(request.url).hostname;
  const domain = host === 'flisk.si' || host.endsWith('.flisk.si') ? '; Domain=flisk.si' : '';
  return `${IGNORE}=${on ? '1' : ''}; Path=/; Max-Age=${on ? 34560000 : 0}; Secure; HttpOnly; SameSite=Lax${domain}`;
}

// Past visits carry no lasting code: leave out the ones from this place and system, on the owner's sites, up to now.
export async function hidePast(env, login, request, now = Date.now()) {
  const country = countryName(request.cf?.country), city = String(request.cf?.city || '').slice(0, 60);
  if (!country || !city) return false;
  const who = [login, country, city, parseUa(request.headers.get('user-agent') || '').os];
  await env.DB.prepare('DELETE FROM hidden_visits WHERE owner = ? AND country = ? AND city = ? AND os = ?').bind(...who).run();
  await env.DB.prepare('INSERT INTO hidden_visits (owner, country, city, os, before) VALUES (?, ?, ?, ?, ?)').bind(...who, now).run();
  // The oldest rules go first. Each one makes that person's own queries longer.
  if (!onList(env, login)) await env.DB.prepare('DELETE FROM hidden_visits WHERE owner = ?1 AND rowid NOT IN (SELECT rowid FROM hidden_visits WHERE owner = ?1 ORDER BY before DESC LIMIT 10)').bind(login).run();
  resetHiddenCache();
  return true;
}
