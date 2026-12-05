import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';

// Tap targets (WCAG 2.5.8): the sign-out avatar was 24x24 and the language picker 28px tall, so each gets an invisible
// ::after that extends its hit area to 40px without changing how it looks.
test('the header sign-out avatar reaches a 40px hit area through an invisible extension', () => {
  expect(CSS).toMatch(/\.av\{position:relative\}/);
  expect(CSS).toMatch(/\.av::after\{content:"";position:absolute;inset:-8px\}/);
});

test('the language picker reaches a 40px hit area through an invisible extension', () => {
  expect(CSS).toMatch(/\.lang>summary\{position:relative\}/);
  expect(CSS).toMatch(/\.lang>summary::after\{content:"";position:absolute;inset:-7px -6px\}/);
});

test('language menu rows are 40px tall on touch widths', () => {
  expect(CSS).toMatch(/@media \(max-width:760px\)\{\.lang-menu a\{padding-top:10px;padding-bottom:10px\}\}/);
});

test('the sites search field is at least 40px tall and the skip link is too once focused', () => {
  expect(CSS).toMatch(/\.srch input\{padding-top:11px;padding-bottom:11px\}/);
  expect(CSS).toMatch(/\.skip-link\{min-height:40px\}/);
});
