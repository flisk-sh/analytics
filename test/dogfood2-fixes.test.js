import { test, expect } from 'bun:test';
import { newSitePage } from '../src/ui.js';

test('a refused domain stays in the field, marked invalid, and the reason is read out', () => {
  const page = newSitePage('odykyi', 'That is not a domain. Use something like flisk.sh.', 'blog.my-company .com');
  expect(page).toContain('value="blog.my-company .com" aria-invalid="true" aria-describedby="derr"');
  expect(page).toContain('<p id="derr" role="alert"');
  expect(newSitePage('odykyi', 'x', '"><script>')).not.toContain('"><script>');
});

import { loginPage } from '../src/ui.js';
import { CSS } from '../src/css.js';
import { notFoundPage } from '../src/not-found.js';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');

test('signed in, the Hindi page offers the way back to your sites instead of a second sign-in', () => {
  const page = loginPage('', 'hi', true);
  expect(page).toContain('<a class="gbtn" href="/">अपनी साइटें खोलें</a>');
  expect(page).not.toContain('/auth/login');
  expect(loginPage('', 'hi')).toContain('/auth/login');
});

test('the heatmap Page menu has its own id, so its label and focus land on it', () => {
  expect(ui).toContain('<label class="hl" for="hpg">Page</label><select id="hpg">');
  expect(ui).toContain("hm.f='#hpg'");
});

test('phones: KPI labels wrap above the number instead of being cut', () => {
  expect(CSS).toContain('@media (max-width:640px){.k{flex-direction:column;align-items:flex-start;gap:6px}.kc{display:none}.kt>*{white-space:normal;overflow:visible}');
});

test('the 404 page matches the dark look', () => {
  expect(notFoundPage()).toContain('background:#0d0a09');
});

test('install count is grouped, and dates name the year when a range crosses one', () => {
  expect(ui).toContain("j.current.pageviews.toLocaleString('en-US')+' pageview'");
  expect(ui).toContain("labY(f.t,st,y)+' – '+labY(l.t,st,y)");
});
