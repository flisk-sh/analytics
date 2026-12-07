import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';

test('the heatmap checkbox label reaches 44px in both dimensions with a coarse pointer', () => {
  expect(CSS).toMatch(/@media \(pointer:coarse\)\{\s*#heat \.exp\{display:flex;flex-wrap:wrap;align-items:center;gap:8px 4px\}\s*\.hbg\{min-width:44px;min-height:44px\}\s*\}/);
});
