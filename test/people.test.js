import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { handle } from '../src/index.js';
import { fillPeople, fillSoon, resetFill } from '../src/people.js';
import { makeSession, readSession, sessionCookie, signIn } from './session.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const OLD = '2015-01-01T00:00:00Z';
const NEW = '2026-06-01T00:00:00Z';
const ROW = Date.parse('2020-01-01T00:00:00Z');
const real = globalThis.fetch;
let warn;
beforeEach(() => { resetFill(); warn = spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { globalThis.fetch = real; warn.mockRestore(); });

const envWith = (sites = { 'flisk.sh': 'odykyi' }) => {
  const env = fakeEnv({ DB: sqliteD1(sites) });
  env.DB.db.query('UPDATE sites SET created = ?').run(ROW);
  return env;
};
const people = (env) => env.DB.db.query('SELECT login, github_id FROM people ORDER BY login').all();
const set = (env, id) => env.DB.db.query('INSERT INTO people VALUES (?, ?)').run('odykyi', id);
const github = (users) => async (u) => {
  const user = users[String(u).split('/users/')[1]];
  return user ? Response.json(user) : new Response('{}', { status: 404 });
};
const get = async (env, path, id) => handle(new Request(`https://analytics.flisk.si${path}`, { headers: { cookie: (await makeSession(env, 'odykyi', Date.now(), id)).split(';')[0] } }), env);
const me = (id, made = OLD) => ({ login: 'odykyi', id, created_at: made });

test('sign-in makes a new row and puts the id in the session', async () => {
  const env = envWith({});
  const res = await signIn(env, me(7, NEW));
  expect(res.status).toBe(302);
  expect(people(env)).toEqual([{ login: 'odykyi', github_id: 7 }]);
  expect(await readSession(env, sessionCookie(res))).toMatchObject({ login: 'odykyi', id: 7 });
});

test('sign-in fills an empty id', async () => {
  const env = envWith();
  set(env, null);
  expect((await signIn(env, me(7))).status).toBe(302);
  expect(people(env)).toEqual([{ login: 'odykyi', github_id: 7 }]);
});

test('sign-in by an account newer than the rows leaves the id empty', async () => {
  const env = envWith();
  expect((await signIn(env, me(9, NEW))).status).toBe(302);
  expect(people(env)).toEqual([]);
  expect(warn.mock.calls.join()).not.toContain('odykyi');
});

test('another id than the stored one does not own the rows', async () => {
  const env = envWith();
  set(env, 7);
  const res = await signIn(env, me(9));
  expect(res.status).toBe(403);
  expect(sessionCookie(res)).toBeUndefined();
  for (const path of ['/', '/tokens', '/site/flisk.sh', '/api/sites', '/api/logs?site=flisk.sh']) expect((await get(env, path, 9)).status).toBe(403);
  expect(people(env)).toEqual([{ login: 'odykyi', github_id: 7 }]);
  expect(env.DB.db.query('SELECT * FROM owner_marks').all()).toEqual([]);
  expect((await get(env, '/tokens', 7)).status).toBe(200);
});

test('with an empty id everything works as before', async () => {
  expect((await get(envWith(), '/site/flisk.sh', 9)).status).toBe(200);
});

test('the fill asks GitHub once per name: found, reused and unknown', async () => {
  const env = envWith({ 'a.example': 'kept', 'b.example': 'taken', 'c.example': 'gone' });
  let calls = 0;
  const answer = github({ kept: { id: 1, created_at: OLD }, taken: { id: 2, created_at: NEW } });
  const fetchImpl = (u) => { calls += 1; return answer(u); };
  expect(await fillPeople(env, fetchImpl)).toBe(true);
  expect(people(env)).toEqual([{ login: 'gone', github_id: null }, { login: 'kept', github_id: 1 }, { login: 'taken', github_id: null }]);
  expect(warn.mock.calls.join()).not.toContain('taken');
  await fillPeople(env, fetchImpl);
  expect(calls).toBe(3);
});

test('the fill takes the oldest row from any table, in small batches, and retries after a GitHub error', async () => {
  const env = envWith(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`s${i}.example`, `p${i}`])));
  env.DB.db.query('INSERT INTO tokens VALUES (?, ?, ?, ?)').run('h', 'p0', 'agent', Date.parse('2010-01-01'));
  expect(await fillPeople(env, async () => new Response('', { status: 403 }))).toBe(false);
  expect(people(env)).toEqual([]);
  const ok = async () => Response.json({ id: 5, created_at: OLD });
  expect(await fillPeople(env, ok)).toBe(false);
  expect(people(env)).toHaveLength(5);
  expect(await fillPeople(env, ok)).toBe(true);
  expect(people(env)).toHaveLength(7);
  expect(people(env)[0]).toEqual({ login: 'p0', github_id: null }); // the key is older than the account
});

test('/health starts the fill after its answer, once', async () => {
  const env = envWith();
  globalThis.fetch = github({ odykyi: me(7) });
  const waits = [];
  const health = () => handle(new Request('https://analytics.flisk.si/health'), env, { waitUntil: (p) => waits.push(p) });
  await health();
  await health();
  expect(waits).toHaveLength(1);
  await waits[0];
  fillSoon(env, (p) => waits.push(p), Date.now() + 7200_000);
  expect(waits).toHaveLength(1);
  expect(people(env)).toEqual([{ login: 'odykyi', github_id: 7 }]);
});
