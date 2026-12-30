// Site records in D1, shared by the cabinet and the agent API.
import { onList } from './auth.js';
import { PROOF_PATH, proofLine, provesDomain, refusal } from './claim.js';
import { limit } from './limits.js';
import { isOrg } from './org.js';
import { validDomain } from './stats.js';
import { isTeam, mayUse, teamCopy, teamsOf } from './teams.js';
import { sha } from './tokens.js';

export function cleanDomain(input) {
  const d = String(input || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
  return validDomain(d) ? d : '';
}

export async function ownerOf(env, domain) {
  const row = await env.DB.prepare('SELECT owner FROM sites WHERE domain = ?').bind(domain).first();
  return row?.owner || '';
}

export async function listDomains(env, login) {
  const { results } = await env.DB.prepare('SELECT domain FROM sites WHERE owner = ? ORDER BY created').bind(login).all();
  return (results || []).map((r) => r.domain);
}

// May this person see ('read') or change ('change') this site? who is { login, id }.
export async function may(env, who, action, domain) {
  return mayUse(env, who, action, await ownerOf(env, domain));
}

// Every site the person can see: their own, then those of their teams.
export async function sitesOf(env, who) {
  const own = await listDomains(env, who.login);
  const teams = await teamsOf(env, who);
  for (const t of teams) own.push(...(await listDomains(env, t.id)));
  return own;
}

// Flisk's own websites: those of Flisk's own people (ALLOWED_LOGINS) and of their teams.
export async function fliskSites(env) {
  const owners = String(env.ALLOWED_LOGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const [id, team] of await teamCopy(env)) if (team.listed) owners.push(id);
  return [...new Set((await Promise.all(owners.map((o) => listDomains(env, o)))).flat())];
}

// Gives own sites to one of Flisk's own teams (to: its id), or takes such a team's sites to oneself (to: ''). The person presses,
// and is an admin of the team; Login is asked once for all of them. Only Flisk's teams: a team of others would be a way around
// the limits of one person. Returns { moved }, or { error } when nothing was moved.
export async function moveSites(env, who, domains, to, now = Date.now()) {
  const teams = await teamsOf(env, who, { change: true, now });
  if (!teams) return { error: 'Flisk Login did not answer. Nothing was moved. Try again in a minute.' };
  const copy = await teamCopy(env, now);
  const mine = new Set(teams.filter((t) => t.role === 'admin' && copy.get(t.id)?.listed).map((t) => t.id));
  const moves = [];
  for (const domain of new Set(domains)) {
    const owner = await ownerOf(env, domain);
    if (to ? mine.has(to) && owner === who.login : mine.has(owner)) moves.push([domain, owner]);
  }
  // Taking back counts against the limit of the person, as adding does.
  if (!to && !onList(env, who.login) && (await listDomains(env, who.login)).length + moves.length > limit(env, 'PERSON_SITES')) return { error: `You can have ${limit(env, 'PERSON_SITES')} websites of your own. Nothing was moved.` };
  if (!moves.length) return { moved: 0 };
  const done = await env.DB.batch(moves.map(([domain, owner]) => env.DB.prepare('UPDATE sites SET owner = ? WHERE domain = ? AND owner = ?').bind(to || who.login, domain, owner)));
  return { moved: done.filter((r) => (r?.meta?.changes ?? 0) > 0).length };
}

// Cloudflare keeps a visit record for three months, and nobody can delete one earlier. So a removed domain is held for this long:
// only the person who removed it can add it again, because whoever has the domain reads its old records too.
export const HOLD_DAYS = 95;
const heldSince = (now) => now - HOLD_DAYS * 864e5;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// Who removed a site, as a code: a hash of a secret and the GitHub id (the name when no id is stored). Not a name, so it can stay
// when the person deletes their data, and somebody who gets the same GitHub name later has another code.
async function personCode(env, login) {
  const id = (await env.DB.prepare('SELECT github_id FROM people WHERE login = ?').bind(login).first())?.github_id;
  return (await sha(`${env.HASH_SECRET || ''}|removed|${id ?? String(login).toLowerCase()}`)).slice(0, 32);
}

// Adding a site you already own is fine and changes nothing. Someone else's site is refused,
// so a stranger cannot register (and read the stats of) a domain that is already taken. Whoever shows that the website is
// theirs takes it over (docs/adr/0033), so adding a domain first does not keep its real owner out.
//
// The claim is one atomic statement: the row is written only when the domain is free, not held for someone else, and the person
// still has a place, so two requests at the same moment can neither both win a domain nor both take the last place.
// PERSON_DOMAINS also counts the removed domains that are still held, so removing one is no way to hold any number of them.
const ADD = `INSERT INTO sites (domain, owner, created) SELECT ?1, ?2, ?3
  WHERE NOT EXISTS (SELECT 1 FROM removed_sites WHERE domain = ?1 AND who <> ?4 AND removed > ?5)
  AND (?6 IS NULL OR ((SELECT COUNT(*) FROM sites WHERE owner = ?2) < ?6
    AND (SELECT COUNT(*) FROM sites WHERE owner = ?2) + (SELECT COUNT(*) FROM removed_sites WHERE who = ?4 AND removed > ?5 AND domain <> ?1) < ?7))
  ON CONFLICT(domain) DO NOTHING`;
// The same limits as ADD, for a domain that moves from one person to another.
const TAKE = `UPDATE sites SET owner = ?2, created = ?3, project_id = NULL WHERE domain = ?1 AND owner = ?8
  AND (?6 IS NULL OR ((SELECT COUNT(*) FROM sites WHERE owner = ?2) < ?6
    AND (SELECT COUNT(*) FROM sites WHERE owner = ?2) + (SELECT COUNT(*) FROM removed_sites WHERE who = ?4 AND removed > ?5 AND domain <> ?1) < ?7))`;

export async function addSite(env, login, input, now = Date.now(), fetchImpl = fetch) {
  const domain = cleanDomain(input);
  if (!domain) return { error: 'That is not a domain. Use something like flisk.sh.', status: 400 };
  // A website of your team is there already, also when its address is not one you could claim yourself.
  const owned = await ownerOf(env, domain);
  if (isTeam(owned) && (await mayUse(env, { login }, 'read', owned))) return { domain, created: false };
  const free = onList(env, login);
  const no = free ? '' : refusal(login, domain);
  if (no) return { error: no, status: 403, code: 'not_your_domain', hint: 'Add a domain that is yours.' };
  const max = limit(env, 'PERSON_SITES'), domains = limit(env, 'PERSON_DOMAINS');
  const code = await personCode(env, login);
  const res = await env.DB.prepare(ADD).bind(domain, login, now, code, heldSince(now), free ? null : max, domains).run();
  if ((res?.meta?.changes ?? 0) > 0) {
    await env.DB.prepare('DELETE FROM removed_sites WHERE domain = ?').bind(domain).run();
    return { domain, created: true };
  }
  // Not written: it is yours already (a no-op), someone else's, held, or there is no place left.
  const owner = await ownerOf(env, domain);
  if (owner === login) return { domain, created: false };
  if (owner && (await provesDomain(login, domain, fetchImpl))) {
    const taken = await env.DB.prepare(TAKE).bind(domain, login, now, code, heldSince(now), free ? null : max, domains, owner).run();
    if ((taken?.meta?.changes ?? 0) > 0) return { domain, created: true };
  } else if (owner) {
    const how = `If it is yours, put a file at https://${domain}${PROOF_PATH} with the line "${proofLine(login)}", then add it again.`;
    return { error: `That site belongs to someone else. ${how}`, status: 409, code: 'site_taken', hint: how };
  }
  const held = await env.DB.prepare('SELECT removed FROM removed_sites WHERE domain = ? AND who <> ? AND removed > ?').bind(domain, code, heldSince(now)).first();
  if (held) return { error: `Someone else removed that website a short time ago. Its old numbers are still kept, so nobody else can add it before ${dayOf(held.removed + HOLD_DAYS * 864e5)}.`, status: 409, code: 'site_held', hint: 'Use another domain, or wait until that day.' };
  if ((await listDomains(env, login)).length >= max) return { error: `You can have ${max} websites here. Remove one to add another.`, status: 403, code: 'site_limit', hint: 'Remove a website on its page in the cabinet, then try again.' };
  return { error: `You can add ${domains} different websites in three months, and removed ones count. You can still add a website again that you removed.`, status: 403, code: 'domain_limit', hint: 'Wait until an old one is three months old.' };
}

// Clicks deleted at once with a site. More than that would use up the shared daily writes; dropOldClicks takes the rest, day by day.
const CLICKS_AT_ONCE = 5000;
const inList = (list) => list.map(() => '?').join(', ');

// The statements that take these sites from their owner and hold the domains.
function removal(env, login, domains, code, now) {
  const at = inList(domains), q = (sql, ...args) => env.DB.prepare(sql).bind(...args);
  return [
    q(`INSERT INTO removed_sites (domain, who, removed) SELECT domain, ?, ? FROM sites WHERE owner = ? AND domain IN (${at}) ON CONFLICT(domain) DO UPDATE SET who = excluded.who, removed = excluded.removed`, code, now, login, ...domains),
    q(`DELETE FROM sites WHERE owner = ? AND domain IN (${at})`, login, ...domains),
    q(`DELETE FROM clicks WHERE rowid IN (SELECT rowid FROM clicks WHERE site IN (${at}) LIMIT ?)`, ...domains, CLICKS_AT_ONCE),
    q(`DELETE FROM scrolls WHERE rowid IN (SELECT rowid FROM scrolls WHERE site IN (${at}) LIMIT ?)`, ...domains, CLICKS_AT_ONCE),
  ];
}

// Returns whether it was theirs to remove.
export async function removeSite(env, login, domain, now = Date.now()) {
  const who = typeof login === 'string' ? { login } : login;
  const owner = await ownerOf(env, domain);
  if (isOrg(domain) || !(await mayUse(env, who, 'change', owner))) return false;
  await env.DB.batch(removal(env, owner, [domain], await personCode(env, who.login), now));
  return true;
}

// "Delete my data": the person's sites, keys and every other row with their name, in one transaction. What stays is in PRIVACY.md.
export async function deletePerson(env, login, now = Date.now()) {
  const domains = await listDomains(env, login);
  const q = (sql) => env.DB.prepare(sql).bind(login);
  await env.DB.batch([
    ...(domains.length ? removal(env, login, domains, await personCode(env, login), now) : []),
    q('DELETE FROM tokens WHERE owner = ?'),
    q('DELETE FROM owner_marks WHERE owner = ?'),
    q('DELETE FROM hidden_visits WHERE owner = ?'),
    q('DELETE FROM team_people WHERE login = ?'),
    q('DELETE FROM people WHERE login = ?'),
  ]);
  return { domains, until: dayOf(now + HOLD_DAYS * 864e5) };
}

// The Flisk project a person's site points to, or null (flisk-sh/connectors ADR 0151). Only a pointer: the owner decides, never the id.
export async function projectIds(env, who) {
  const ids = new Map();
  for (const owner of [who.login, ...(await teamsOf(env, who)).map((t) => t.id)]) {
    const { results } = await env.DB.prepare('SELECT domain, project_id FROM sites WHERE owner = ?').bind(owner).all();
    for (const r of results || []) ids.set(r.domain, r.project_id || null);
  }
  return ids;
}

// Written only from a press. Returns whether the person may change that site.
export async function setProjectId(env, who, domain, id) {
  const owner = await ownerOf(env, domain);
  if (!(await mayUse(env, who, 'change', owner))) return false;
  const res = await env.DB.prepare('UPDATE sites SET project_id = ? WHERE domain = ? AND owner = ?').bind(id, domain, owner).run();
  return (res?.meta?.changes ?? 0) > 0;
}

// The host of what the platform calls a project's site: no scheme, no www, no path, lower case. '' when it is not a domain.
export const hostOfSite = cleanDomain;
