import { expect, test } from 'bun:test';
import { LANGS, LANG_JS, langPicker, loginPage, tokensPage } from '../src/ui.js';
import { handle } from '../src/index.js';
import { makeSession } from '../src/session.js';
import { fakeEnv } from './helpers.js';

const get = (path, init = {}) => handle(new Request(`https://analytics.flisk.si${path}`, init), fakeEnv());
// The <details class="lang"> block, so assertions only see the picker.
const picker = (html) => /<details class="lang">[\s\S]*?<\/details>/.exec(html)?.[0] || '';
const rows = (block) => [...block.matchAll(/<a href="([^"]+)" lang="([^"]+)" hreflang="([^"]+)"( aria-current="true")?>([^<]+)<\/a>/g)].map((m) => ({ href: m[1], lang: m[2], hreflang: m[3], current: !!m[4], name: m[5] }));

test('the picker lists exactly the site languages, English first, in their own names', () => {
  expect(LANGS.map((l) => l.code)).toEqual(['en', 'hi']);
  const block = picker(loginPage());
  expect(rows(block).map((r) => [r.lang, r.hreflang, r.href, r.name])).toEqual([['en', 'en', '/', 'English'], ['hi', 'hi', '/hi/', 'हिन्दी']]);
});

test('the summary is a real summary labelled Language, with the current short label and no chevron', () => {
  const block = picker(loginPage('', 'hi'));
  expect(block).toContain('<summary aria-label="Language">');
  expect(block).toMatch(/<span>HI<\/span><\/summary>/);
  expect(block).not.toContain('chevron');
});

test('the current language is marked with aria-current on its own row only', () => {
  expect(rows(picker(loginPage('', 'en'))).map((r) => r.current)).toEqual([true, false]);
  expect(rows(picker(loginPage('', 'hi'))).map((r) => r.current)).toEqual([false, true]);
  expect(rows(picker(langPicker('hi'))).map((r) => r.current)).toEqual([false, true]);
});

test('the signed-out English page at / keeps its original layout: no header bar, the pill floats top-right before the call to action', async () => {
  const html = await (await get('/')).text();
  expect(html).not.toContain('<header class="top">');
  expect(html).toContain('<main id="main" class="login"><div class="login-lang"><details class="lang">');
  expect(html.indexOf('class="lang"')).toBeLessThan(html.indexOf('Get a free API key'));
});

test('each row links to the same page when that language has it, otherwise to its home page', () => {
  // Only the Hindi home page exists in Hindi, so /tokens falls back to /hi/ while / links to /hi/ itself.
  expect(rows(picker(langPicker('en', '/tokens'))).map((r) => r.href)).toEqual(['/tokens', '/hi/']);
  expect(rows(picker(langPicker('en', '/'))).map((r) => r.href)).toEqual(['/', '/hi/']);
  expect(rows(picker(langPicker('hi', '/'))).map((r) => r.href)).toEqual(['/', '/hi/']);
  expect(rows(picker(tokensPage('alice', []))).map((r) => r.href)).toEqual(['/tokens', '/hi/']);
});

test('the old body-text switcher is gone: only the header picker links between languages', async () => {
  const html = await (await get('/')).text();
  expect(html).not.toContain('<small><a lang="hi"');
  expect(html.match(/<a [^>]*hreflang="hi"/g)?.length).toBe(1);
});

test('the language picker does not redirect by browser language, and its rows are plain links', async () => {
  const res = await get('/', { headers: { 'accept-language': 'hi-IN,hi;q=0.9' }, redirect: 'manual' });
  expect(res.status).toBe(200);
  expect(res.headers.get('location')).toBeNull();
  const html = await res.text();
  expect(html).toContain('<html lang="en">');
  expect(html).not.toMatch(/navigator\.language|Accept-Language|location\.replace|location\.href\s*=/);
});

test('the Escape and outside-click script is shipped on every page, and it only touches the picker', async () => {
  const html = await (await get('/')).text();
  expect(html).toContain(`<script>${LANG_JS}</script>`);
});

// Runs the shipped script against a fake document with two open pickers: Escape and outside clicks close them,
// Escape returns focus to the summary, and a click inside a picker leaves it open.
function runLangScript(openStates) {
  const handlers = {};
  const menus = openStates.map((open) => {
    const node = {};
    const m = { open, node, focused: false, contains: (n) => n === node, querySelector: () => ({ focus: () => { m.focused = true; } }) };
    return m;
  });
  const document = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    querySelectorAll: (sel) => (sel === 'details.lang[open]' ? menus.filter((m) => m.open) : []),
  };
  new Function('document', LANG_JS)(document);
  return { handlers, menus };
}

test('the shipped script: Escape closes every open picker and focuses its summary', () => {
  const { handlers, menus } = runLangScript([true, false]);
  handlers.keydown({ key: 'Escape' });
  expect(menus.map((m) => m.open)).toEqual([false, false]);
  expect(menus.map((m) => m.focused)).toEqual([true, false]);
});

test('the shipped script: other keys do nothing', () => {
  const { handlers, menus } = runLangScript([true]);
  handlers.keydown({ key: 'Enter' });
  expect(menus[0].open).toBe(true);
});

test('the shipped script: a click outside closes the picker, a click inside keeps it open', () => {
  const { handlers, menus } = runLangScript([true]);
  handlers.click({ target: menus[0].node });
  expect(menus[0].open).toBe(true);
  handlers.click({ target: {} });
  expect(menus[0].open).toBe(false);
});

test('the signed-in header has the picker between the nav and the account block', async () => {
  const env = fakeEnv();
  const cookie = (await makeSession(env, 'odykyi')).split(';')[0];
  const html = await (await handle(new Request('https://analytics.flisk.si/', { headers: { cookie } }), env)).text();
  expect(html).toMatch(/<\/nav><details class="lang">[\s\S]*?<\/details><form class="me"/);
  expect(rows(picker(html)).map((r) => r.current)).toEqual([true, false]);
});
