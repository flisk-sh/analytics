import { expect, test } from 'bun:test';
import { endowment, endowmentAnswer, endowmentParams } from '../src/endowment.js';
import { handle } from '../src/index.js';
import { makeSession } from './session.js';
import { createToken } from '../src/tokens.js';
import { fakeCache, fakeEnv } from './helpers.js';

const NOW = Date.parse('2026-12-21T10:00:00Z');
const params = (q) => endowmentParams((k) => new URLSearchParams(q).get(k));

test('the rows become visitors and endowed, with the window start', () => {
  const out = endowmentAnswer([{ kind: '', v: '480' }, { kind: 'event', v: '120' }], { site: 'flisk.sh', event: 'owned', days: 30 }, NOW);
  expect(out).toEqual({ site: 'flisk.sh', event: 'owned', since: '2026-11-21', days: 30, visitors: 480, endowed: 120 });
});

test('zero visitors is a plain zero answer, not an error', () => {
  const none = endowmentAnswer([], { site: 'flisk.sh', event: 'owned', days: 7 }, NOW);
  expect([none.visitors, none.endowed]).toEqual([0, 0]);
  const noEvent = endowmentAnswer([{ kind: '', v: 12 }], { site: 'flisk.sh', event: 'owned', days: 7 }, NOW);
  expect([noEvent.visitors, noEvent.endowed]).toEqual([12, 0]);
});

test('endowed never exceeds visitors, and junk numbers count as zero', () => {
  // An event sent from code under Do Not Track has no pageview next to it.
  expect(endowmentAnswer([{ kind: '', v: 3 }, { kind: 'event', v: 5 }], { site: 'a.b', event: 'owned', days: 1 }, NOW).endowed).toBe(3);
  expect(endowmentAnswer([{ kind: 'event', v: 5 }], { site: 'a.b', event: 'owned', days: 1 }, NOW)).toMatchObject({ visitors: 0, endowed: 0 });
  expect(endowmentAnswer([{ kind: '', v: -4 }, { kind: 'event', v: 'x' }], { site: 'a.b', event: 'owned', days: 1 }, NOW)).toMatchObject({ visitors: 0, endowed: 0 });
});

test('days are clamped to 1..30 with 30 as the default, like the heatmap', () => {
  expect(params('days=999').days).toBe(30);
  expect(params('days=0').days).toBe(30);
  expect(params('days=-5').days).toBe(1);
  expect(params('days=abc').days).toBe(30);
  expect(params('days=7.9').days).toBe(7);
  expect(params('').days).toBe(30);
});

test('the event name must be a-z 0-9 . _ - up to 40 characters, and is never cleaned', () => {
  expect(params('').event).toBe('owned');
  expect(params('event=key_created').event).toBe('key_created');
  expect(params(`event=${'a'.repeat(40)}`)).not.toBeNull();
  for (const bad of ['', 'a'.repeat(41), 'Owned', "x'y", 'a b', 'a;b', 'a/b', 'ow\u00e9']) {
    expect(params(`event=${encodeURIComponent(bad)}`)).toBeNull();
  }
});

test('one query, cached: a second call reads nothing, and the event goes into the query as checked text', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return [{ kind: '', v: '20' }, { kind: 'event', v: '5' }]; };
  const cache = fakeCache();
  const a = await endowment({}, 'flisk.sh', { event: 'owned', days: 30 }, { sql, cache, now: NOW });
  const b = await endowment({}, 'flisk.sh', { event: 'owned', days: 30 }, { sql, cache, now: NOW });
  expect(seen).toHaveLength(1);
  expect(b).toEqual(a);
  expect(seen[0]).toContain("index1 = 'flisk.sh'");
  expect(seen[0]).toContain("blob15 = 'owned'");
  expect(seen[0]).toContain("INTERVAL '30' DAY");
  await endowment({}, 'flisk.sh', { event: 'other', days: 30 }, { sql, cache, now: NOW });
  expect(seen).toHaveLength(2); // another event is another cache entry
  await expect(endowment({}, 'flisk.sh', { event: "x' OR '1'='1", days: 30 }, { sql, cache })).rejects.toThrow();
  await expect(endowment({}, "a.b' --", { event: 'owned', days: 30 }, { sql, cache })).rejects.toThrow();
  expect(seen).toHaveLength(2);
});

const get = (e, path, headers) => handle(new Request(`https://analytics.flisk.si${path}`, { headers }), e);
const withSql = async (rowsOf, run) => {
  const real = globalThis.fetch, queries = [];
  globalThis.fetch = async (_u, init) => { queries.push(init.body); return new Response(JSON.stringify({ data: rowsOf(init.body) })); };
  try { return await run(queries); } finally { globalThis.fetch = real; }
};
const env = () => fakeEnv({ CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 'tok' });

test('GET /api/endowment is refused without a sign-in or key, and for a site that is not yours', async () => {
  const e = env();
  await withSql(() => [], async (queries) => {
    expect((await get(e, '/api/endowment?site=flisk.sh&event=owned')).status).toBe(401);
    expect((await get(e, '/api/endowment?site=flisk.sh', { authorization: `Bearer fa_${'0'.repeat(32)}` })).status).toBe(401);
    const cookie = (await makeSession(e, 'someone-else')).split(';')[0];
    expect((await get(e, '/api/endowment?site=flisk.sh', { cookie })).status).toBe(401); // not on ALLOWED_LOGINS
    const mine = (await makeSession(e, 'odykyi')).split(';')[0];
    e.sites.set('theirs.example', 'someone');
    expect((await get(e, '/api/endowment?site=theirs.example', { cookie: mine })).status).toBe(404);
    expect((await get(e, '/api/endowment?site=nope', { cookie: mine })).status).toBe(404);
    expect((await get(e, '/api/endowment', { cookie: mine })).status).toBe(404);
    expect(queries).toHaveLength(0);
  });
});

test('GET /api/endowment answers with an API key (what gel endowment sends) and asks one query', async () => {
  const e = env();
  const { token } = await createToken(e, 'odykyi', 'gel');
  await withSql(() => [{ kind: '', v: '480' }, { kind: 'event', v: '120' }], async (queries) => {
    const res = await get(e, '/api/endowment?site=flisk.sh&event=owned&days=30', { authorization: `Bearer ${token}` });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    const body = await res.json();
    expect(Object.keys(body)).toEqual(['site', 'event', 'since', 'days', 'visitors', 'endowed']);
    expect([body.site, body.event, body.days, body.visitors, body.endowed]).toEqual(['flisk.sh', 'owned', 30, 480, 120]);
    // Besides the look for crawlers, which all reads share for an hour (docs/adr/0037).
    expect(queries.filter((q) => !String(q).includes('HAVING direct'))).toHaveLength(1);
    expect(JSON.stringify(body)).not.toMatch(/blob|hash|203\.0\.113/);
  });
});

test('GET /api/endowment refuses a bad event name with a 400 before any query', async () => {
  const e = env();
  const cookie = (await makeSession(e, 'odykyi')).split(';')[0];
  await withSql(() => [], async (queries) => {
    for (const bad of ['Owned', 'a'.repeat(41), "x'--", '', 'a b']) {
      const res = await get(e, `/api/endowment?site=flisk.sh&event=${encodeURIComponent(bad)}`, { cookie });
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe('bad_event');
    }
    expect(queries).toHaveLength(0);
  });
});

test('GET /api/endowment with no visitors answers zeros, and clamps days', async () => {
  const e = env();
  const cookie = (await makeSession(e, 'odykyi')).split(';')[0];
  await withSql(() => [], async (queries) => {
    const body = await (await get(e, '/api/endowment?site=flisk.sh&days=500', { cookie })).json();
    expect([body.event, body.days, body.visitors, body.endowed]).toEqual(['owned', 30, 0, 0]);
    expect(queries[0]).toContain("INTERVAL '30' DAY");
  });
});

test('GET /api/endowment says stats are unavailable when Analytics Engine fails', async () => {
  const e = env();
  const cookie = (await makeSession(e, 'odykyi')).split(';')[0];
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response('down', { status: 500 });
  const log = console.error;
  console.error = () => {};
  try {
    const res = await get(e, '/api/endowment?site=flisk.sh', { cookie });
    expect(res.status).toBe(502);
    expect((await res.json()).code).toBe('endowment_unavailable');
  } finally { globalThis.fetch = real; console.error = log; }
});

test('the OpenAPI document lists /api/endowment with its two parameters', async () => {
  const doc = await (await get(env(), '/openapi.json')).json();
  const op = doc.paths['/api/endowment'].get;
  expect(op.operationId).toBe('endowment');
  expect(op.parameters.map((p) => p.name)).toEqual(['site', 'event', 'days']);
});
