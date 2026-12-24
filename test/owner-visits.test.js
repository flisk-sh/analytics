import { afterEach, beforeEach, expect, test } from 'bun:test';
import { handleBeacon, isOwnVisit, markOwner, resetSitesCache } from '../src/ingest.js';
import { handle } from '../src/index.js';
import { makeSession } from './session.js';
import { beacon, fakeCache, fakeEnv, sqliteD1 } from './helpers.js';

let cache;
const saved = globalThis.caches;
beforeEach(() => { resetSitesCache(); cache = fakeCache(); globalThis.caches = { default: cache }; });
afterEach(() => { globalThis.caches = saved; });

const cookieFor = async (env, login) => (await makeSession(env, login)).split(';')[0];
const page = (cookie, ip = '203.0.113.9') => new Request('https://analytics.flisk.si/', { headers: { cookie, 'user-agent': beacon({}).headers.get('user-agent'), 'cf-connecting-ip': ip } });

test('the owner signed in to analytics is not counted on their *.flisk.si site', async () => {
  const env = fakeEnv();
  const cookie = await cookieFor(env, 'odykyi');
  await handleBeacon(beacon({ d: 'chat.flisk.si', p: '/' }, { origin: 'https://chat.flisk.si', cookie }), env);
  await handleBeacon(beacon({ d: 'chat.flisk.si', e: 'click', p: '/', l: 'https://github.com/x' }, { origin: 'https://chat.flisk.si', cookie }), env);
  expect(env.points).toHaveLength(0);
});

test('someone else signed in to analytics still counts on a site they do not own', async () => {
  const env = fakeEnv();
  const cookie = await cookieFor(env, 'someone');
  await handleBeacon(beacon({ d: 'chat.flisk.si', p: '/' }, { origin: 'https://chat.flisk.si', cookie }), env);
  expect(env.points).toHaveLength(1);
});

test('a forged or expired cookie does not hide a visit', async () => {
  const env = fakeEnv();
  // Not the last character: it holds spare bits, so another letter there can decode to the same signature.
  const forged = (await cookieFor(env, 'odykyi')).replace(/.(?=.{9}$)/, (c) => (c === 'A' ? 'B' : 'A'));
  const expired = (await makeSession(env, 'odykyi', Date.now() - 8 * 86400_000)).split(';')[0];
  for (const cookie of [forged, expired]) await handleBeacon(beacon({ d: 'chat.flisk.si', p: '/' }, { origin: 'https://chat.flisk.si', cookie }), env);
  expect(env.points).toHaveLength(2);
});

test('on another domain (flisk.sh) the owner is known by the mark their dashboard left in D1 for the day', async () => {
  const env = fakeEnv({ DB: sqliteD1() });
  await handle(page(await cookieFor(env, 'odykyi')), env);
  const rows = env.DB.db.query('SELECT * FROM owner_marks').all();
  expect(rows).toHaveLength(1);
  expect(rows[0].owner).toBe('odykyi');
  expect(JSON.stringify(rows)).not.toContain('203.0.113.9'); // the IP is never stored
  await handle(page(await cookieFor(env, 'odykyi')), env);
  expect(env.DB.db.query('SELECT * FROM owner_marks').all()).toHaveLength(1); // one mark a day, not one a page
  // A beacon in another isolate (fresh memory) reads the mark from D1.
  resetSitesCache();
  await handleBeacon(beacon({ d: 'flisk.sh', p: '/' }), env);
  expect(env.points).toHaveLength(0);
  // Another IP, or the next day, is a visitor again.
  await handleBeacon(beacon({ d: 'flisk.sh', p: '/' }, { 'cf-connecting-ip': '198.51.100.7' }), env);
  expect(env.points).toHaveLength(1);
  expect(await isOwnVisit(env, beacon({ d: 'flisk.sh' }), 'flisk.sh', Date.now() + 86400_000)).toBe(false);
});

test("a mark left by one owner does not hide visits to another owner's site, and old marks are cleared", async () => {
  const env = fakeEnv({ DB: sqliteD1() });
  env.DB.db.query("INSERT INTO owner_marks VALUES ('2000-01-01', 'old', 'odykyi')").run();
  await markOwner(env, page(''), 'odykyi');
  expect(env.DB.db.query("SELECT * FROM owner_marks WHERE key = 'old'").all()).toHaveLength(0);
  await handleBeacon(beacon({ d: 'theirs.example', p: '/' }, { origin: 'https://theirs.example' }), env);
  expect(env.points).toHaveLength(1);
});
