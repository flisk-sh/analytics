// The typeface is Flisk Sans, loaded from flisk.si (stylesheet) and GitHub (files): every page kind links it, the CSP lets it in,
// and no text font is served from here any more. The code font (JetBrains Mono) stays self-hosted.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../src/index.js';
import { CSS } from '../src/css.js';
import { fakeEnv } from './helpers.js';

const root = new URL('../', import.meta.url);
const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
const origin = 'https://analytics.flisk.si';

test('the signed-out home, the Hindi home and the 404 page link Flisk Sans', async () => {
  for (const path of ['/', '/hi/', '/nope-xyz']) {
    const res = await handle(new Request(origin + path), fakeEnv());
    expect(await res.text()).toContain(LINK);
  }
});

test('the privacy page links Flisk Sans and says GitHub receives the IP address', () => {
  const html = readFileSync(new URL('public/privacy/index.html', root), 'utf8');
  expect(html).toContain(LINK);
  expect(html).toContain('"Flisk Sans"');
  for (const text of [html, readFileSync(new URL('PRIVACY.md', root), 'utf8')]) {
    expect(text).toContain('Flisk Sans');
    expect(text).toContain('raw.githubusercontent.com');
    expect(text).toContain('GitHub receives your IP address');
  }
});

test('the CSP lets the stylesheet and the font files in', async () => {
  const csp = (await handle(new Request(origin + '/'), fakeEnv())).headers.get('content-security-policy');
  expect(csp).toMatch(/style-src [^;]*https:\/\/flisk\.si/);
  expect(csp).toMatch(/font-src [^;]*https:\/\/raw\.githubusercontent\.com/);
});

test('text uses Flisk Sans first, headlines weigh 450, and no Inter Tight is left', () => {
  expect(CSS).toContain("--sans:'Flisk Sans',system-ui,sans-serif");
  expect(CSS).toContain("--serif:'Flisk Sans',system-ui,sans-serif");
  expect(CSS).toMatch(/\.ph h1[^{]*\{font-weight:450;letter-spacing:-\.016em\}/);
  expect(CSS).not.toContain('Inter Tight');
  expect(readdirSync(new URL('public/fonts/', root)).filter((f) => /intertight/i.test(f))).toEqual([]);
  for (const f of readdirSync(new URL('public/fonts/', root)).filter((f) => f.endsWith('.css'))) {
    expect(readFileSync(new URL(`public/fonts/${f}`, root), 'utf8')).not.toContain('Inter Tight');
  }
});
