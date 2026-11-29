import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { TOOLS } from '../src/mcp.js';
import { fakeEnv } from './helpers.js';

const get = (path, method = 'GET') => handle(new Request(`https://analytics.flisk.si${path}`, { method }), fakeEnv());

test('both well-known paths answer the same JSON with no sign-in', async () => {
  const [a, b] = await Promise.all(['/.well-known/mcp-server-card.json', '/.well-known/mcp/server-card.json'].map((p) => get(p)));
  expect(a.status).toBe(200);
  expect(a.headers.get('content-type')).toMatch(/^application\/json/);
  expect(await a.text()).toBe(await b.text());
});

test('the card points at /mcp and asks for the key as a Bearer header', async () => {
  const card = await (await get('/.well-known/mcp-server-card.json')).json();
  expect(card.name).toBe('si.flisk/analytics');
  expect(card.description.length).toBeLessThanOrEqual(100);
  expect(card.remotes).toHaveLength(1);
  expect(card.remotes[0].url).toBe('https://analytics.flisk.si/mcp');
  expect(card.remotes[0].headers[0].value).toStartWith('Bearer ');
});

test('the card lists exactly the tools the server registers', async () => {
  const card = await (await get('/.well-known/mcp-server-card.json')).json();
  expect(card.tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));
});

test('HEAD works and POST is refused', async () => {
  expect((await get('/.well-known/mcp-server-card.json', 'HEAD')).status).toBe(200);
  expect((await get('/.well-known/mcp-server-card.json', 'POST')).status).toBe(405);
});
