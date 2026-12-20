import { test, expect } from 'bun:test';
import { plan, canRead } from '../scripts/worker-secrets.mjs';

const env = { CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_ANALYTICS_TOKEN: 'tok' };
const names = (p) => p.map(([n]) => n);

test('a new Worker gets its random secrets, account id and stats token', () => {
  expect(names(plan([], env))).toEqual(['SESSION_SECRET', 'HASH_SECRET', 'CF_ACCOUNT_ID', 'CF_API_TOKEN']);
  const [[, session], [, hash]] = plan([], env);
  expect(session).toMatch(/^[0-9a-f]{64}$/);
  expect(hash).not.toBe(session);
});

test('existing signing secrets are never replaced; only the stats token follows the rotator', () => {
  const have = ['SESSION_SECRET', 'HASH_SECRET', 'CF_ACCOUNT_ID', 'CF_API_TOKEN'];
  expect(names(plan(have, env))).toEqual(['CF_API_TOKEN']);
  expect(plan(have, {})).toEqual([]);
});

test('a token Cloudflare refuses is reported as unreadable', async () => {
  expect(await canRead('acc', 'tok', async () => ({ ok: true }))).toBe(true);
  expect(await canRead('acc', 'tok', async () => ({ ok: false }))).toBe(false);
});
