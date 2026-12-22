// "Cookieless" is a promise about visitors (docs/adr/0002-visitors-get-no-cookies-owners-do.md). Only sign-in sets cookies, and PRIVACY.md lists them.
import { beforeEach, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { makeSession } from '../src/session.js';
import { beacon, fakeEnv } from './helpers.js';

const file = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
beforeEach(() => resetSitesCache());

test('a visitor gets no cookie: not from the tracker, not from a counted beacon', async () => {
  expect(file('public/a.js') + file('public/h.js')).not.toMatch(/\bcookie\s*=|\.cookie\b|cookieStore/);
  const env = fakeEnv();
  const res = await handleBeacon(beacon({ d: 'flisk.sh', p: '/' }), env);
  expect(env.points).toHaveLength(1);
  expect(res.headers.get('set-cookie')).toBeNull();
});

test('the public page sets no cookie before sign-in, and sign-in sets only its own', async () => {
  const env = fakeEnv();
  const get = (path) => handle(new Request(`https://analytics.flisk.si${path}`), env);
  expect((await get('/')).headers.get('set-cookie')).toBeNull();
  const names = (await get('/auth/login')).headers.getSetCookie().map((c) => c.split('=')[0]);
  expect(names.sort()).toEqual(['fa_next', 'fa_state']);
  expect(await makeSession(env, 'odykyi')).toStartWith('fa_sess=');
});

test('PRIVACY.md names every cookie the code sets', () => {
  const src = readdirSync(new URL('../src', import.meta.url)).map((f) => file(`src/${f}`)).join('\n');
  const set = [...src.matchAll(/`\$\{(\w+)\}=[^`\n]*Path=/g)].map((m) => new RegExp(`const ${m[1]} = '(\\w+)'`).exec(src)?.[1]);
  expect([...new Set(set)].sort()).toEqual(['fa_fresh', 'fa_next', 'fa_sess', 'fa_state']);
  for (const name of set) expect(file('PRIVACY.md')).toContain(`\`${name}\``);
});
