// "Cookieless" is a promise about visitors (docs/adr/0002-visitors-get-no-cookies-owners-do.md). Only sign-in sets cookies, and PRIVACY.md lists them
// and everything else that is stored.
import { beforeEach, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { BLOBS, handleBeacon, resetSitesCache } from '../src/ingest.js';
import { makeSession } from './session.js';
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
  expect(names.sort()).toEqual(['__Host-flisk_analytics_state']);
  expect(await makeSession(env, 'odykyi')).toStartWith('__Host-flisk_analytics=');
});

test('PRIVACY.md names every cookie the code sets', () => {
  const src = readdirSync(new URL('../src', import.meta.url)).filter((f) => f !== 'flisk-session.js').map((f) => file(`src/${f}`)).join('\n');
  const set = [...src.matchAll(/`\$\{(\w+)\}=[^`\n]*Path=/g)].map((m) => new RegExp(`const ${m[1]} = '(\\w+)'`).exec(src)?.[1]);
  expect([...new Set(set)].sort()).toEqual(['fa_fresh', 'fa_ignore']);
  for (const name of [...new Set(set), '__Host-flisk_analytics', '__Host-flisk_analytics_state']) expect(file('PRIVACY.md')).toContain(`\`${name}\``);
});

test('PRIVACY.md names every table, and every field of a visit', () => {
  const page = file('PRIVACY.md');
  const sql = ['schema.sql', ...readdirSync(new URL('../migrations', import.meta.url)).map((f) => `migrations/${f}`)].map(file).join('\n');
  const tables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);
  expect(tables.length).toBeGreaterThan(5);
  for (const table of tables) expect(page).toContain(`- \`${table}\`:`);
  // A new field in a visit record needs its words here and in PRIVACY.md.
  const words = {
    path: "page's path", source: 'the source', channel: 'its kind', country: 'country', browser: 'browser', os: 'operating system', device: 'kind of device',
    visitor: 'a visitor code', sid: 'random id of the browser tab', campaign: '`utm_campaign`', region: 'region', city: 'city', theme: 'colour theme',
    kind: 'page view, custom event, and click', target: 'the name of the event, or the address of the link', language: "browser's first language", utm_source: '`utm_source`', utm_medium: '`utm_medium`',
    network: 'network the request came from', referrer: 'came from another site', trends: 'may be counted in the public trends',
  };
  expect(Object.keys(words).sort()).toEqual([...BLOBS].sort());
  for (const w of Object.values(words)) expect(page).toContain(w);
});
