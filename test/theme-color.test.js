import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';

const home = async () => (await handle(new Request('https://analytics.flisk.si/'), {})).text();

test('the home page declares a theme-color matching the dark page background', async () => {
  const html = await home();
  expect(html).toContain('<meta name="theme-color" content="#0d0a09">');
  expect(html).not.toContain('content="#f7f5e4"');
});
