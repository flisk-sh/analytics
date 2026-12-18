import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';

const home = async () => (await handle(new Request('https://analytics.flisk.si/'), {})).text();

// The Ember look is dark only: one near-black warm theme, so the browser draws its own controls dark too.
test('the home page declares color-scheme: dark', async () => {
  expect(await home()).toMatch(/color-scheme:\s*dark/i);
});

test('the page background is near-black and the text is light', async () => {
  const root = (await home()).match(/:root\{color-scheme[^}]*\}/)[0];
  expect(root).toContain('--bg:#0d0a09');
  expect(root).toContain('--ink:#f7ede8');
});
