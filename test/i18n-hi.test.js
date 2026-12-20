import { expect, test } from 'bun:test';
import { HI, tr } from '../src/i18n-hi.js';
import { loginPage } from '../src/ui.js';
import { handle } from '../src/index.js';
import { fakeEnv } from './helpers.js';

const get = (path, init = {}) => handle(new Request(`https://analytics.flisk.si${path}`, init), fakeEnv());
const hreflangs = (html) => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`);
const SET = ['en https://analytics.flisk.si/', 'hi https://analytics.flisk.si/hi/', 'x-default https://analytics.flisk.si/'];

test('/hi/ is lang hi with a Hindi title and description, canonical to itself, og:locale hi_IN', () => {
  const html = loginPage('', 'hi');
  expect(html).toContain('<html lang="hi">');
  expect(html).toContain(`<title>${HI['Sign in · Flisk Analytics']}</title>`);
  expect(html).toContain(`<meta name="description" content="${HI['Cookieless analytics for the Flisk sites: a small script counts pageviews without cookies or a consent banner, with private numbers.']}">`);
  expect(html).toContain('<link rel="canonical" href="https://analytics.flisk.si/hi/">');
  expect(html).toContain('<meta property="og:locale" content="hi_IN">');
  expect(html).toContain('<meta property="og:url" content="https://analytics.flisk.si/hi/">');
  expect(html).toContain('जानिए कि आपकी साइट पर कौन आता है।');
  expect(hreflangs(html)).toEqual(SET);
});

test('English stays the default: lang en, canonical to /, same hreflang set, no Hindi body text', () => {
  const html = loginPage();
  expect(html).toContain('<html lang="en">');
  expect(html).toContain('<title>Sign in · Flisk Analytics</title>');
  expect(html).toContain('<link rel="canonical" href="https://analytics.flisk.si/">');
  expect(html).toContain('<meta property="og:locale" content="en_US">');
  expect(html).toContain('Know who comes to your site.');
  expect(html).not.toContain(HI['Know who comes to your site.']);
  expect(hreflangs(html)).toEqual(SET);
});

test('every Hindi entry is filled in, and a string with no entry stays English', () => {
  for (const [k, v] of Object.entries(HI)) expect(v.trim().length, k).toBeGreaterThan(0);
  expect(tr('hi', 'Something unknown')).toBe('Something unknown');
  expect(tr('en', 'Skip to content')).toBe('Skip to content');
});

test('the Worker serves /hi and /hi/ in Hindi without sign-in, and / stays English', async () => {
  const [en, hi, hi2] = await Promise.all([get('/'), get('/hi'), get('/hi/')]);
  expect(await en.text()).toContain('<html lang="en">');
  for (const r of [hi, hi2]) {
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/html');
    expect(await r.text()).toContain('<html lang="hi">');
  }
});

test('no redirect by browser language in either direction', async () => {
  const en = await get('/', { headers: { 'accept-language': 'hi-IN,hi;q=0.9' }, redirect: 'manual' });
  expect(en.status).toBe(200);
  expect(await en.text()).toContain('<html lang="en">');
  const hi = await get('/hi/', { headers: { 'accept-language': 'en-US' }, redirect: 'manual' });
  expect(hi.status).toBe(200);
});

test('/hi/ answers only GET and HEAD', async () => {
  const res = await get('/hi/', { method: 'POST' });
  expect(res.status).toBe(405);
  expect(res.headers.get('allow')).toBe('GET, HEAD');
});

test('the tracking script tag is the same on the Hindi page', async () => {
  const html = await (await get('/hi/')).text();
  expect(html).toContain('<script defer data-domain="analytics.flisk.si" src="https://analytics.flisk.si/a.js"></script>');
});
