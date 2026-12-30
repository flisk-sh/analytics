// The GitHub id behind each login name (docs/adr/0003-owners-are-known-by-github-id.md). Sites, keys, marks and hidden
// visits stay keyed by login; `people` says which GitHub account that login means. Visit counting never reads it.

// Every row that names an owner, with the time it speaks of, in epoch ms.
const ROWS = `SELECT owner AS login, created AS t FROM sites WHERE owner NOT GLOB 'team_*'
  UNION ALL SELECT owner, created FROM tokens
  UNION ALL SELECT owner, CAST(strftime('%s', day) AS INTEGER) * 1000 FROM owner_marks
  UNION ALL SELECT owner, before FROM hidden_visits`;
// An account made after the oldest row did not make that row: the name was reused.
const reused = (created, oldest) => oldest != null && created > oldest;
const warnReused = () => console.warn('people: a GitHub account was made after the oldest row under its name; id left empty');
const idOf = async (env, login) => (await env.DB.prepare('SELECT github_id FROM people WHERE login = ?').bind(login).first())?.github_id ?? null;

// False only when the login's rows belong to another GitHub account. With no id on either side, true: as before.
export async function ownsName(env, { login, id }) {
  if (!id) return true;
  const stored = await idOf(env, login);
  return stored === null || stored === id;
}

// At sign-in: keep the id login.flisk.si gave, only where there is none yet. Returns what ownsName returns.
export async function saveSignIn(env, { login, id, created }) {
  if (!id) return true;
  const stored = await idOf(env, login);
  if (stored !== null) return stored === id;
  if (!Number.isFinite(created)) return true;
  const oldest = (await env.DB.prepare(`SELECT MIN(t) AS t FROM (${ROWS}) WHERE login = ?`).bind(login).first())?.t;
  if (reused(created, oldest)) warnReused();
  else await env.DB.prepare('INSERT INTO people (login, github_id) VALUES (?, ?) ON CONFLICT(login) DO UPDATE SET github_id = excluded.github_id WHERE people.github_id IS NULL').bind(login, id).run();
  return true;
}

// Before a signed-in person adds something: keep the id of their session when the name has no site, no key and no id here. That is a
// browser that was still signed in when they pressed "Delete my data". Without the id, a removed site would not be known as theirs.
export async function keepId(env, { login, id } = {}) {
  if (id) await env.DB.prepare('INSERT INTO people (login, github_id) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM sites WHERE owner = ?1) AND NOT EXISTS (SELECT 1 FROM tokens WHERE owner = ?1) ON CONFLICT(login) DO NOTHING').bind(login, id).run();
}

// The one-time fill for rows made before `people`: a few logins a run, each asked once. A login that GitHub does not
// know (404), or whose account is newer than its rows, is stored with no id and not asked again. Any other failure
// stores nothing, so a later run tries it again. Returns true when no login is left to ask.
export const FILL_BATCH = 5;
export async function fillPeople(env, fetchImpl = fetch) {
  const { results = [] } = await env.DB.prepare(`SELECT login, MIN(t) AS t FROM (${ROWS}) WHERE login NOT IN (SELECT login FROM people) GROUP BY login LIMIT ${FILL_BATCH}`).all();
  const headers = { 'user-agent': 'flisk-analytics', accept: 'application/vnd.github+json' };
  // The OAuth app's own credentials raise GitHub's limit from 60 an hour for a shared Worker address.
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) headers.authorization = `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`;
  for (const { login, t } of results) {
    const res = await fetchImpl(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers });
    let id = null;
    if (res.status !== 404) {
      if (!res.ok) return false;
      const user = await res.json();
      const created = Date.parse(user.created_at);
      if (!Number.isSafeInteger(user.id) || !Number.isFinite(created)) return false;
      if (reused(created, t)) warnReused();
      else id = user.id;
    }
    await env.DB.prepare('INSERT INTO people (login, github_id) VALUES (?, ?) ON CONFLICT(login) DO NOTHING').bind(login, id).run();
  }
  return results.length < FILL_BATCH;
}

// At most one run an hour per isolate, after the answer is sent, and none once nothing is left.
let filledAt = 0;
let filled = false;
export function resetFill() { filledAt = 0; filled = false; }
export function fillSoon(env, waitUntil, now = Date.now()) {
  if (filled || !waitUntil || !env.DB || now - filledAt < 3600_000) return;
  filledAt = now;
  waitUntil(fillPeople(env).then((done) => { filled = done; }).catch(() => console.warn('people: fill did not finish; it runs again later')));
}
