import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';

const home = async () => (await handle(new Request('https://analytics.flisk.si/'), {})).text();

test('the home page declares color-scheme: light dark', async () => {
  const html = await home();
  expect(html).toMatch(/color-scheme:\s*light dark/i);
});

test('the home page CSS has a prefers-color-scheme: dark block overriding background and text colours', async () => {
  const html = await home();
  const darkBlock = html.match(/@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)\s*\{[\s\S]*?\}\s*\}/);
  expect(darkBlock).not.toBeNull();
  expect(darkBlock[0]).toContain('--bg:#161614');
  expect(darkBlock[0]).toContain('--ink:');
});
