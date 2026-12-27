// POST /cli, the weekly count of the Flisk CLI (docs/adr/0017).
import { afterEach, expect, test } from 'bun:test';
import { CLI_INDEX, cleanReport, handleCliCount, isoWeek } from '../src/cli-count.js';
import { handle } from '../src/index.js';
import { addSite } from '../src/sites.js';
import { fakeCache, fakeEnv, UA } from './helpers.js';

const NOW = Date.parse('2026-12-30T10:00:00Z'); // 2026-W53
const GOOD = '{"week":"2026-W52","healthyStacks":2}';
const post = (body, headers = {}) => new Request('https://analytics.flisk.si/cli', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

const realCaches = globalThis.caches;
afterEach(() => { globalThis.caches = realCaches; });

test('a report is stored as its week and its number, and nothing about who sent it', async () => {
  const env = fakeEnv();
  const request = post(GOOD, { 'user-agent': UA, 'cf-connecting-ip': '203.0.113.9', 'accept-language': 'nl', cookie: 'a=b' });
  Object.defineProperty(request, 'cf', { value: { country: 'NL', city: 'Utrecht', asn: 1136, asOrganization: 'KPN' } });
  const res = await handleCliCount(request, env, NOW);
  expect([res.status, res.headers.get('set-cookie')]).toEqual([204, null]);
  expect(env.points).toEqual([{ indexes: [CLI_INDEX], blobs: ['2026-W52'], doubles: [2] }]);
});

test('the Worker answers at /cli, without the database or the counter', async () => {
  const env = fakeEnv({ DB: null, COUNTER: null });
  const res = await handle(post(JSON.stringify({ week: isoWeek(Date.now() - 7 * 86400_000), healthyStacks: 1 })), env);
  expect(res.status).toBe(204);
  expect(env.points.length).toBe(1);
  for (const method of ['GET', 'OPTIONS', 'PUT']) {
    const no = await handle(new Request('https://analytics.flisk.si/cli', { method }), env);
    expect([no.status, no.headers.get('allow'), no.headers.get('access-control-allow-origin')]).toEqual([405, 'POST', null]);
  }
  expect(env.points.length).toBe(1);
});

test('anything but a recent week and a small whole number is refused', async () => {
  const bad = ['', 'x', 'null', '[]', '2', '{}',
    ...[0, -1, 1.5, 101, '2', null].map((healthyStacks) => JSON.stringify({ week: '2026-W52', healthyStacks })),
    ...['2026-W40', '2027-W01', '2026-W54', '2026-52', 'x', 202652, ['2026-W52']].map((week) => JSON.stringify({ week, healthyStacks: 2 })),
    '{"week":"2026-W52","healthyStacks":2,"project":"shop"}'];
  const env = fakeEnv();
  for (const body of bad) {
    expect([body, cleanReport(body, NOW)]).toEqual([body, null]);
    expect((await handleCliCount(post(body), env, NOW)).status).toBeGreaterThanOrEqual(400);
  }
  expect((await handleCliCount(post(GOOD, { 'content-type': 'text/plain' }), env, NOW)).status).toBe(415);
  expect(env.points).toEqual([]);
});

test('a body that is too long is not read to its end', async () => {
  let chunks = 0;
  const body = new ReadableStream({ pull(c) { chunks++; if (chunks > 50) c.close(); else c.enqueue(new Uint8Array(150)); } });
  const env = fakeEnv();
  expect((await handleCliCount(post(body), env, NOW)).status).toBe(413);
  expect(chunks).toBeLessThan(10);
  expect(env.points).toEqual([]);
});

test('this week and the twelve before it are recent', () => {
  for (const week of ['2026-W53', '2026-W52', '2026-W41']) expect(cleanReport(JSON.stringify({ week, healthyStacks: 100 }), NOW)).toEqual({ week, healthyStacks: 100 });
});

test('weeks are ISO weeks in UTC, as the CLI writes them', () => {
  for (const [day, week] of [['2026-12-27T23:59:59Z', '2026-W52'], ['2026-12-28T00:00:00Z', '2026-W53'], ['2027-01-03T12:00:00Z', '2026-W53'], ['2027-01-04T00:00:00Z', '2027-W01'], ['2024-12-30T00:00:00Z', '2025-W01']]) expect(isoWeek(Date.parse(day))).toBe(week);
});

test('it has a daily cap of its own', async () => {
  globalThis.caches = { default: fakeCache() };
  const env = fakeEnv({ CLI_PER_DAY: '2' });
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push((await handleCliCount(post(GOOD), env, NOW)).status);
  expect(statuses).toEqual([204, 204, 429]);
  expect([...caches.default.m.keys()]).toEqual(['https://cap.invalid/2026-12-30/cli']);
});

test('the name of the records can never be a site', async () => {
  expect((await addSite(fakeEnv(), 'odykyi', CLI_INDEX)).status).toBe(400);
});
