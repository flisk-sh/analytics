// The post-deploy smoke checks (scripts/smoke.mjs) pass against the app itself, so a change that would fail them
// live fails here first.
import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { CHECKS, smoke } from '../scripts/smoke.mjs';
import { fakeEnv } from './helpers.js';

test('every post-deploy smoke check passes against the app', async () => {
  resetSitesCache();
  const env = fakeEnv();
  const get = (path, headers = {}) => handle(new Request(`https://analytics.flisk.si${path}`, { headers }), env);
  expect(CHECKS.length).toBeGreaterThanOrEqual(9);
  expect(await smoke(get)).toEqual([]);
});

test('a broken answer is reported, not ignored', async () => {
  const problems = await smoke(async () => new Response('nope', { status: 500 }));
  expect(problems.length).toBe(CHECKS.length);
});
