// Teams (flisk-sh/connectors ADR 0176, docs/adr/0034): a site can belong to a team. Login says who is in one, and this file
// decides who may see and change a site. A member sees a team's sites; an admin also changes them.
// Login is asked with a call signed for one person (ADR 0129), and its answer is kept for 15 minutes. A change always asks again.
// While Login does not answer, the last answer is good for one hour for reading, and no team site is changed.
import { onList } from './auth.js';
import { newestKey, signServiceJwt } from './service-jwt.js';

export const ORIGIN = 'https://login.flisk.si';
export const FRESH_MS = 15 * 60_000;
export const STALE_MS = 3600_000;
export const WAIT_MS = 2000;
const RETRY_MS = 60_000;
const MAX_KEPT = 500;
const TEAM = /^team_[0-9a-f]{32}$/;

export const isTeam = (owner) => TEAM.test(String(owner));

let kept = new Map(); // GitHub id -> { at, teams, failed }
let cache = new Map(); // what was read from team_people, per minute
export function resetTeams() { kept = new Map(); cache = new Map(); }

const isAnswer = (t) => isTeam(t?.id) && typeof t.name === 'string' && ['member', 'admin'].includes(t.role);

async function ask(env, who, now) {
  const key = newestKey(env);
  const send = env.LOGIN ? (req) => env.LOGIN.fetch(req) : null;
  if (!key || !send) return null;
  const jwt = await signServiceJwt({ iss: 'analytics', kid: key.kid, aud: ORIGIN, login: who.login, githubId: who.id, action: 'team_list', why: 'person' }, key.privateKey, now / 1000);
  const req = new Request(`${ORIGIN}/teams`, { headers: { authorization: `Bearer ${jwt}`, 'user-agent': 'flisk-analytics' }, signal: AbortSignal.timeout(WAIT_MS) });
  const res = await Promise.race([send(req), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), WAIT_MS))]);
  const data = res.status === 200 ? await res.json() : null;
  return Array.isArray(data?.teams) ? data.teams.filter(isAnswer).map(({ id, name, role }) => ({ id, name, role })) : null;
}

const idOf = async (env, who) => who.id ?? (await env.DB.prepare('SELECT github_id FROM people WHERE login = ?').bind(who.login).first())?.github_id;

// Writes the copy in team_people, only where it differs.
async function remember(env, login, teams) {
  const { results = [] } = await env.DB.prepare('SELECT team_id, team_name, role FROM team_people WHERE login = ?').bind(login).all();
  const line = (rows) => rows.map((r) => `${r.team_id}|${r.team_name}|${r.role}`).sort().join('\n');
  if (line(results.filter((r) => r.team_id)) === line(teams.map((t) => ({ team_id: t.id, team_name: t.name, role: t.role })))) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM team_people WHERE login = ?').bind(login),
    ...teams.map((t) => env.DB.prepare('INSERT INTO team_people (login, team_id, team_name, role) VALUES (?, ?, ?, ?)').bind(login, t.id, t.name, t.role)),
  ]);
  cache = new Map();
}

// The teams of one person as [{ id, name, role }]. For a change: null when Login did not answer. who is { login, id }; a caller with only the name (an API key) gets the id
// that is stored for it. change: ask Login now, and count nothing when it does not answer.
export async function teamsOf(env, who, { change = false, now = Date.now() } = {}) {
  if (!env.LOGIN || !newestKey(env) || !who?.login) return [];
  const id = await idOf(env, who);
  if (!id) return [];
  const hit = kept.get(id);
  if (!change && hit && (now - hit.at < FRESH_MS || now - hit.failed < RETRY_MS)) return now - hit.at < STALE_MS ? hit.teams : [];
  let teams = null;
  try {
    teams = await ask(env, { login: who.login, id }, now);
  } catch {
    teams = null;
  }
  if (!teams) {
    console.warn('teams: login did not answer');
    if (kept.size >= MAX_KEPT) kept = new Map();
    kept.set(id, { at: hit?.at ?? -Infinity, teams: hit?.teams ?? [], failed: now });
    return change ? null : hit && now - hit.at < STALE_MS ? hit.teams : [];
  }
  if (kept.size >= MAX_KEPT) kept = new Map();
  kept.set(id, { at: now, teams, failed: -Infinity });
  await remember(env, who.login, teams).catch((e) => console.warn('teams: not stored', String(e?.message ?? e).slice(0, 100)));
  return teams;
}

// May this person see ('read') or change ('change') a site with this owner?
export async function mayUse(env, who, action, owner, now = Date.now()) {
  if (!owner) return false;
  if (owner === who.login) return true;
  if (!isTeam(owner)) return false;
  const team = (await teamsOf(env, who, { change: action === 'change', now }))?.find((t) => t.id === owner);
  return action === 'read' ? Boolean(team) : team?.role === 'admin';
}

// The whole copy, read at most once a minute per isolate: team id -> { members: Set of names, listed: an admin is one of Flisk's own people }.
export async function teamCopy(env, now = Date.now()) {
  const hit = cache.get('all');
  if (hit && now - hit.at < 60_000) return hit.teams;
  const teams = new Map();
  try {
    const { results = [] } = await env.DB.prepare('SELECT login, team_id, role FROM team_people').all();
    for (const r of results) {
      if (!r.team_id) continue;
      const t = teams.get(r.team_id) ?? teams.set(r.team_id, { members: new Set(), listed: false }).get(r.team_id);
      t.members.add(r.login);
      if (r.role === 'admin' && onList(env, r.login)) t.listed = true;
    }
  } catch { /* no table yet */ }
  cache.set('all', { at: now, teams });
  return teams;
}

// Flisk's own websites have no personal limits, also when a team of Flisk's own people owns them.
export const listedOwner = async (env, owner, now) => onList(env, owner) || (isTeam(owner) && Boolean((await teamCopy(env, now)).get(owner)?.listed));
// And neither has someone who reads in such a team.
export async function listedReader(env, login, now = Date.now()) {
  if (onList(env, login)) return true;
  return [...(await teamCopy(env, now)).values()].some((t) => t.listed && t.members.has(login));
}
// Whose numbers an owner's sites are part of: Flisk's own people and their teams are one side, everyone else is their own.
// A site can count a visit for another site of the same side (src/ingest.js), before and after it moves to a team.
export function sideOf(env, teams) {
  return (owner) => (onList(env, owner) || teams.get(owner)?.listed ? 'flisk' : owner);
}
