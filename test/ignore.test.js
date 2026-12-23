import { afterEach, beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { makeSession } from './session.js';
import { beacon, fakeCache, fakeEnv, sqliteD1 } from './helpers.js';

const saved = globalThis.caches;
beforeEach(() => { resetSitesCache(); globalThis.caches = { default: fakeCache() }; });
afterEach(() => { globalThis.caches = saved; });

test('a browser with the cookie is not counted, on a flisk.si site and on flisk.sh', async () => {
  const env = fakeEnv();
  for (const d of ['chat.flisk.si', 'flisk.sh']) await handleBeacon(beacon({ d, p: '/' }, { origin: `https://${d}`, cookie: 'x=1; fa_ignore=1' }), env);
  expect(env.points).toHaveLength(0);
});

test('/_f/ignore sets the cookie on the domain it is asked on, and ?on=0 removes it', async () => {
  const get = async (u) => (await handle(new Request(u), fakeEnv())).headers.get('set-cookie');
  expect(await get('https://flisk.sh/_f/ignore')).toBe('fa_ignore=1; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax');
  expect(await get('https://analytics.flisk.si/_f/ignore?on=0')).toBe('fa_ignore=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax; Domain=flisk.si');
});

test('the button sets the flisk.si cookie, goes on to flisk.sh and hides past visits once', async () => {
  const env = fakeEnv({ DB: sqliteD1(), PUBLIC_ORIGIN: 'https://analytics.flisk.si' });
  const cookie = (await makeSession(env, 'odykyi')).split(';')[0];
  const press = async (origin) => {
    const req = new Request('https://analytics.flisk.si/ignore', { method: 'POST', body: new URLSearchParams({ on: '1' }), headers: { cookie, origin, 'user-agent': beacon({}).headers.get('user-agent') } });
    Object.defineProperty(req, 'cf', { value: { country: 'NL', city: 'Somewhere' } });
    return handle(req, env);
  };
  expect((await press('https://evil.example')).status).toBe(403);
  const res = await press('https://analytics.flisk.si');
  await press('https://analytics.flisk.si');
  expect(res.headers.get('set-cookie')).toContain('Domain=flisk.si');
  expect(await res.text()).toContain('url=https://flisk.sh/_f/ignore?on=1');
  expect(env.DB.db.query('SELECT owner, country, city FROM hidden_visits').all()).toEqual([{ owner: 'odykyi', country: 'Netherlands', city: 'Somewhere' }]);
});
