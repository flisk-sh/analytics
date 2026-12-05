import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';
import { sitesPage } from '../src/ui.js';

// Text fields had outline:0 with no replacement, so Tab reached them with no visible focus. The rule below must come
// last in CSS so it wins over `.form input{outline:0}`, and the search box must not reset its own outline inline.
test('text inputs show a focus ring when focused from the keyboard', () => {
  expect(CSS).toMatch(/input:focus-visible\{outline:2px solid var\(--ink\);outline-offset:2px\}\n`?$/);
  expect(CSS.lastIndexOf('input:focus-visible{')).toBeGreaterThan(CSS.lastIndexOf('.form input{'));
});

test('the sites search box does not remove its own focus outline', () => {
  const html = sitesPage('alice');
  const input = /<input id="q"[^>]*>/.exec(html);
  expect(input).not.toBeNull();
  expect(input[0]).not.toContain('outline:0');
});
