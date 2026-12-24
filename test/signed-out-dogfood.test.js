// Fixes for the signed-out dogfood report of 2026-12-18 (analytics.flisk.si landing, sign-in, public files, /api errors).
import { beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { CSS } from '../src/css.js';
import { createToken } from '../src/tokens.js';
import { fakeEnv } from './helpers.js';
import { signIn } from './session.js';

beforeEach(() => resetSitesCache());
const get = (path, headers = {}, env = fakeEnv()) => handle(new Request(`https://analytics.flisk.si${path}`, { headers }), env);
const head = (html) => html.slice(0, html.indexOf('</head>'));

test('Hindi text is not set in the letter-spaced mono style (ISSUE-001)', () => {
  expect(CSS).toContain(':lang(hi) :is(.m,');
  expect(CSS).toMatch(/:lang\(hi\) :is\([^)]*\)\{font-family:var\(--sans\);letter-spacing:0;text-transform:none\}/);
});

test('a signed-out cabinet page offers Sign in and comes back to that page after sign-in (ISSUE-002)', async () => {
  const page = await (await get('/site/flisk.sh')).text();
  expect(page).toContain('href="/auth/login?next=%2Fsite%2Fflisk.sh"');
  expect(page).toContain('Sign in with GitHub');
  expect(page).not.toContain('Get a free API key');
  const after = async (next) => (await signIn(fakeEnv(), {}, `/auth/login?next=${encodeURIComponent(next)}`)).headers.get('location');
  expect(await after('/site/flisk.sh')).toBe('/site/flisk.sh');
  expect(await after('/tokens')).toBe('/tokens');
  // Anything that is not a cabinet page falls back to the sites list.
  for (const bad of ['https://evil.example/', '//evil.example', '/api/sites', '/site/a/b/c']) expect(await after(bad)).toBe('/');
});

test('while sign-in is closed, the landing page says so and a refused login says how to ask (ISSUE-003)', async () => {
  const page = await (await get('/')).text();
  expect(page).toContain('Not open to new people right now: ask at <a href="mailto:hello@flisk.sh">hello@flisk.sh</a>.');
  const hi = await (await get('/hi/')).text();
  expect(hi).toContain('अभी नए लोगों के लिए खुला नहीं है');
  const res = await signIn(fakeEnv(), { login: 'stranger' });
  expect(res.status).toBe(403);
  expect(await res.text()).toContain('Flisk Analytics is not open to new people right now, and stranger is not on the list. Ask at hello@flisk.sh.');
});

test('only the landing pages can be indexed, and robots.txt agrees with the sitemap (ISSUE-004)', async () => {
  for (const p of ['/', '/hi/']) expect(head(await (await get(p)).text())).not.toContain('noindex');
  for (const p of ['/tokens', '/site/flisk.sh', '/new']) expect(head(await (await get(p)).text())).toContain('<meta name="robots" content="noindex">');
  const robots = await (await get('/robots.txt')).text();
  expect(robots).toContain('Allow: /$\nAllow: /hi/$\nDisallow: /');
  const sitemap = await (await get('/sitemap.xml')).text();
  for (const loc of sitemap.match(/<loc>[^<]+<\/loc>/g)) expect(['<loc>https://analytics.flisk.si/</loc>', '<loc>https://analytics.flisk.si/hi/</loc>']).toContain(loc);
});

test('security.txt always expires months ahead (ISSUE-005)', async () => {
  const text = await (await get('/.well-known/security.txt')).text();
  const when = Date.parse(/^Expires: (.*)$/m.exec(text)[1]);
  expect(when - Date.now()).toBeGreaterThan(150 * 864e5);
  expect(when - Date.now()).toBeLessThan(365 * 864e5);
});

test('/api/* tells an agent how to authenticate, and when its key was refused (ISSUE-006)', async () => {
  const env = fakeEnv();
  const none = await get('/api/heatmap?site=flisk.sh', {}, env);
  expect(none.status).toBe(401);
  expect((await none.json()).code).toBe('sign_in');
  const wrong = await get('/api/heatmap?site=flisk.sh', { authorization: `Bearer fa_${'0'.repeat(32)}` }, env);
  expect(wrong.status).toBe(401);
  expect(await wrong.json()).toMatchObject({ code: 'bad_key', error: 'API key not accepted.' });
  const { token } = await createToken(env, 'odykyi', 'agent');
  expect((await get('/api/sites', { authorization: `Bearer ${token}` }, env)).status).toBe(200);
});
