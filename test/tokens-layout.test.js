import { expect, test } from 'bun:test';
import { tokensPage } from '../src/ui.js';

// A 40-character label with no spaces must not widen its row: the name cell has to be allowed to shrink and wrap,
// or the Revoke button is pushed off a 390px screen and the page scrolls sideways.
test('a long unbroken key label can wrap inside its row', () => {
  const label = 'z'.repeat(40);
  const html = tokensPage('odykyi', [{ id: 'abcdef123456', label, created: Date.UTC(2026, 11, 5) }]);
  const cell = /<b style="([^"]*)">zzzz/.exec(html);
  expect(cell).not.toBeNull();
  expect(cell[1]).toContain('min-width:0');
  expect(cell[1]).toContain('overflow-wrap:anywhere');
});

test('the key date stays on one line', () => {
  const html = tokensPage('odykyi', [{ id: 'abcdef123456', label: 'x', created: Date.UTC(2026, 11, 5) }]);
  expect(html).toMatch(/<span class="m" style="[^"]*white-space:nowrap">2026-12-05<\/span>/);
});
