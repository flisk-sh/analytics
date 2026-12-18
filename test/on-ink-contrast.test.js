import { expect, test } from 'bun:test';
import { CSS } from '../src/css.js';

// The selected KPI tile and the chart tooltip sit on var(--ink), which is near-black in light mode and cream in
// dark mode. Text on them must use the --oi-* tokens, which flip with the theme, and pass WCAG AA (4.5:1).
const lum = (hex) => {
  const c = hex.replace('#', '');
  const f = c.length === 3 ? [...c].map((x) => x + x) : c.match(/../g);
  const [r, g, b] = f.map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9a-f]{3,6})/gi)].map((m) => [m[1], m[2]]));

const light = vars(CSS.match(/:root\{color-scheme[^}]*\}/)[0]);
const dark = vars(CSS.match(/prefers-color-scheme: dark\)\{:root\{[^}]*\}/)[0]);

for (const [name, theme] of [['light', light], ['dark', dark]]) {
  for (const t of ['oi-dim', 'oi-mute', 'oi-hi', 'oi-up', 'oi-dn']) {
    test(`${name} mode: --${t} on the ink surface is at least 4.5:1`, () => {
      expect(theme[t]).toBeDefined();
      expect(ratio(theme[t], theme.ink)).toBeGreaterThanOrEqual(4.5);
    });
  }
}

test('the selected tile and tooltip use no hard-coded text colours', () => {
  const rules = CSS.match(/\.k\.on[^{]*\{[^}]*\}|\.tip[^{]*\{[^}]*\}/g).join('');
  expect(rules).not.toMatch(/color:#/);
});
