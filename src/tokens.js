// API keys for agents: `fa_` plus 32 hex characters. Only a SHA-256 of the key is stored, so a key can be shown once and never again.
import { allowed, onList } from './auth.js';
import { limit } from './limits.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

// The count and the insert are one statement, so two presses at the same moment cannot both take the last place.
export async function createToken(env, login, label, now = Date.now()) {
  const max = onList(env, login) ? null : limit(env, 'PERSON_KEYS');
  const raw = `fa_${hex(crypto.getRandomValues(new Uint8Array(16)))}`;
  const name = String(label || '').trim().slice(0, 40) || 'agent';
  const res = await env.DB.prepare('INSERT INTO tokens (hash, owner, label, created) SELECT ?1, ?2, ?3, ?4 WHERE ?5 IS NULL OR (SELECT COUNT(*) FROM tokens WHERE owner = ?2) < ?5').bind(await sha(raw), login, name, now, max).run();
  if (res?.meta?.changes === 0) return { error: `You can have ${max} API keys. Revoke one to make another.` };
  return { token: raw, label: name };
}

// The login behind `Authorization: Bearer fa_...`, or ''.
export async function bearerLogin(env, request) {
  const m = /^Bearer (fa_[a-f0-9]{32})$/.exec(request.headers.get('authorization') || '');
  if (!m) return '';
  const row = await env.DB.prepare('SELECT owner FROM tokens WHERE hash = ?').bind(await sha(m[1])).first();
  return row?.owner && allowed(env, row.owner) ? row.owner : '';
}

export async function listTokens(env, login) {
  const { results } = await env.DB.prepare('SELECT hash, label, created FROM tokens WHERE owner = ? ORDER BY created DESC').bind(login).all();
  return (results || []).map((r) => ({ id: r.hash.slice(0, 12), label: r.label, created: r.created }));
}

export async function revokeToken(env, login, id) {
  if (!/^[a-f0-9]{12}$/.test(id)) return;
  await env.DB.prepare('DELETE FROM tokens WHERE owner = ? AND substr(hash, 1, 12) = ?').bind(login, id).run();
}

// GEL's probe key (`gelp_` plus 32 hex), from the Worker secret GEL_PROBE_KEY that flisk-sh/secrets sets (mcpProbeKeys).
// It may run the MCP handshake and tools/list, never tools/call: a leak shows the public tool list and nothing else.
// Hashes are compared, not the keys, so the time a compare takes says nothing about the key.
export async function isProbeKey(env, request) {
  const m = /^Bearer (gelp_[a-f0-9]{32})$/.exec(request.headers.get('authorization') || '');
  if (!m || !/^gelp_[a-f0-9]{32}$/.test(env.GEL_PROBE_KEY || '')) return false;
  return (await sha(m[1])) === (await sha(env.GEL_PROBE_KEY));
}
