import { test, expect } from 'bun:test';
import { readFileSync, existsSync } from 'node:fs';
import { publicFile } from '../src/public-files.js';
import { openapi } from '../src/openapi.js';
import { TOOLS } from '../src/mcp.js';

const origin = 'https://analytics.flisk.si';
const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');

test('the repo names an owner', () => {
  expect(existsSync(new URL('../.github/CODEOWNERS', import.meta.url))).toBe(true);
});

test('every MCP tool has a title and says what it may change', () => {
  for (const t of TOOLS) {
    expect(typeof t.title === 'string' && t.title.length > 3).toBe(true);
    expect(typeof t.annotations.readOnlyHint).toBe('boolean');
    expect(typeof t.annotations.destructiveHint).toBe('boolean');
    expect(typeof t.annotations.openWorldHint).toBe('boolean');
  }
  expect(TOOLS.find((t) => t.name === 'add_site').annotations.readOnlyHint).toBe(false);
});

test('every API error carries a code and a hint', () => {
  expect(index).not.toMatch(/json\([45]\d\d, \{ error:/);
  const codes = [...index.matchAll(/apiError\(\d{3}, \{ code: '([a-z_]+)', error: '[^']+', hint: '[^']+' \}\)/g)].map((m) => m[1]);
  expect(codes.length).toBe(index.split('apiError(').length - 1);
  expect(codes).toContain('site_not_found');
});

test('/openapi.json is public, describes every /api route, and llms.txt links it', async () => {
  const res = publicFile('/openapi.json', 'GET', origin);
  expect(res.headers.get('content-type')).toContain('application/json');
  const spec = JSON.parse(await res.text());
  for (const route of index.matchAll(/path === '(\/api\/[a-z]+)' && method === 'GET'/g)) expect(spec.paths[route[1]]?.get).toBeTruthy();
  for (const p of Object.values(openapi(origin).paths)) for (const op of Object.values(p)) {
    expect(op.operationId).toBeTruthy();
    expect(op.description).toBeTruthy();
    expect(Object.keys(op.responses).length).toBeGreaterThan(0);
  }
  const llms = await publicFile('/llms.txt', 'GET', origin).text();
  expect(llms).toContain(`${origin}/openapi.json`);
  expect(llms).toMatch(/^## When to use$/m);
});

test('security.txt expires half a year ahead, so it never runs out', async () => {
  const text = await publicFile('/.well-known/security.txt', 'GET', origin).text();
  const exp = Date.parse(/Expires: (\S+)/.exec(text)[1]);
  expect(exp - Date.now()).toBeGreaterThan(170 * 86400e3);
  expect(exp - Date.now()).toBeLessThan(365 * 86400e3);
});
