import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';
import { notFoundPage } from '../src/not-found.js';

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

// Site detail: the external-link arrows were 20x15 and the period, view and page controls 28-30px tall.
test('external-link arrows reach a 40px hit area through an invisible extension', () => {
  expect(CSS).toMatch(/\.ol\{position:relative\}\.ol::after\{content:"";position:absolute;inset:-13px -11px\}/);
});

test('segmented controls reach at least 40px tall through an invisible extension', () => {
  expect(CSS).toMatch(/\.seg a,\.seg button\{position:relative;z-index:1\}\.seg a::after,\.seg button::after\{content:"";position:absolute;inset:-7px 0\}/);
  expect(CSS).toMatch(/@media \(max-width:760px\)\{\.seg a,\.seg button\{min-width:40px\}\}/);
});

test('the site title link and the heatmap checkbox label reach their hit areas', () => {
  expect(CSS).toMatch(/\.sw\{position:relative\}\.sw::after\{content:"";position:absolute;inset:-4px 0\}/);
  expect(CSS).toMatch(/\.hbg\{display:inline-flex;align-items:center;min-height:32px\}/);
  expect(CSS).toMatch(/@media \(max-width:760px\)\{\.hbg\{min-height:40px\}\}/);
});

test('the heatmap page select is 32px tall on desktop and 40px on touch widths', () => {
  expect(CSS).toMatch(/\.logs select\{min-height:32px\}/);
  expect(CSS).toMatch(/@media \(max-width:760px\)\{\.logs select\{min-height:40px\}\}/);
});

// The standalone 404 page has its own inline style: its one text link was 20px tall.
test('the not-found page link reaches a 40px hit area through an invisible extension', () => {
  const page = notFoundPage();
  expect(page).toContain('a{color:#2357b8;position:relative}a::after{content:"";position:absolute;inset:-12px -10px}');
});

// Text fields need a visible focus ring at 3:1 or better (WCAG 1.4.11). Inputs already have one; selects and textareas
// get the same ring so a future textarea or select cannot fall back to a hidden or low-contrast outline.
test('selects and textareas show the same 2px ink focus ring as inputs', () => {
  expect(CSS).toMatch(/select:focus-visible,textarea:focus-visible\{outline:2px solid var\(--ink\);outline-offset:2px\}\ninput:focus-visible/);
  expect(CSS.lastIndexOf('select:focus-visible,textarea:focus-visible{')).toBeGreaterThan(CSS.lastIndexOf('.form input{'));
});
