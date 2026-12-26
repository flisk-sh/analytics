// The check after a deploy (scripts/store-check.mjs, docs/adr/0014), run against the app and a stand-in for Analytics Engine that
// drops a record over its limits without a word, as the real one does.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { liveVersion, storeCheck } from '../scripts/store-check.mjs';
import { handle } from '../src/index.js';
import { resetSitesCache } from '../src/ingest.js';
import { addSite } from '../src/sites.js';
import { CHECK_SITE, signCheck } from '../src/store-check.js';
import { trends } from '../src/trends.js';
import { fakeEnv, sqliteD1, storable } from './helpers.js';

const TOKEN = 'the-read-token';
// change: what a bad deploy does to a record before it is written.
function live({ change = (p) => p, version = () => 'new', env: over = {} } = {}) {
  resetSitesCache();
  const stored = [];
  const EVENTS = { writeDataPoint: (p) => { try { stored.push(storable(change(p))); } catch { /* dropped, and nobody is told */ } } };
  const env = fakeEnv({ EVENTS, CF_API_TOKEN: TOKEN, DB: sqliteD1(), ...over });
  let clock = Date.now();
  const waits = [];
  const post = (body, headers) => handle(new Request('https://analytics.flisk.si/e', { method: 'POST', body, headers }), { ...env, CF_VERSION_METADATA: { id: version() } });
  // Answers the check's one query: the columns it names, for the index and the path it names.
  const query = async (sql) => {
    const [, index] = /index1 = '([^']*)'/.exec(sql), [, path] = /blob1 = '([^']*)'/.exec(sql);
    const cols = [...sql.matchAll(/(blob|double)(\d+) AS (\w+)/g)];
    return stored.filter((p) => p.indexes[0] === index && p.blobs[0] === path).map((p) => Object.fromEntries(cols.map(([, kind, n, name]) => [name, p[`${kind}s`][n - 1]])));
  };
  const run = (o = {}) => storeCheck({ secret: TOKEN, live: 'new', send: post, query, now: () => clock, sleep: async (ms) => { waits.push(ms); clock += ms; }, ...o });
  return { env, stored, post, run, waits };
}

test('a deploy that stores visits passes, with one record and one read', async () => {
  const app = live();
  let reads = 0;
  expect(await app.run({ log: () => { reads++; } })).toBe('');
  expect(app.stored.length).toBe(1);
  expect(app.stored[0].blobs.length).toBe(20);
  expect([app.waits.length, reads]).toEqual([1, 1]);
});

for (const [name, change] of [
  ['a 21st text field (December 26, 2026)', (p) => ({ ...p, blobs: [...p.blobs, '1'] })],
  ['a 21st number', (p) => ({ ...p, doubles: Array(21).fill(1) })],
  ['a second index', (p) => ({ ...p, indexes: [...p.indexes, 'x'] })],
  ['more than 16 KB of text', (p) => ({ ...p, blobs: p.blobs.with(19, 'x'.repeat(16 * 1024)) })],
  ['an index over 96 bytes', (p) => ({ ...p, indexes: ['x'.repeat(97)] })],
]) {
  test(`a deploy that writes ${name} fails the check`, async () => {
    const app = live({ change });
    expect(await app.run()).toContain('visits are probably not being stored');
    expect(app.stored).toEqual([]);
  });
}

test('a deploy that cannot store a topic fails the check, and a good one leaves none behind', async () => {
  const broken = live();
  broken.env.DB.db.exec('DROP TABLE topic_people');
  expect(await broken.run()).toContain('visits are stored, but a topic');
  const good = live();
  expect(await good.run()).toBe('');
  expect(good.env.DB.db.query('SELECT * FROM topic_people').all()).toEqual([]);
});

test('a record whose columns moved fails the check', async () => {
  expect(await live({ change: (p) => ({ ...p, blobs: p.blobs.with(19, '') }) }).run()).toContain('came back changed');
});

test('a record that the old version stored does not count for the new one', async () => {
  let asked = 0;
  // The old version still answers twice. It stores well, the new one does not.
  const app = live({ version: () => (++asked <= 2 ? 'old' : 'new'), change: (p) => (asked <= 2 ? p : { ...p, blobs: [...p.blobs, '1'] }) });
  expect(await app.run()).toContain('not being stored');
  expect(app.stored.length).toBe(2);
  expect(await live({ version: () => 'old' }).run()).toContain('version old answered, not the new one');
});

test('a read that fails is tried again, and the last error is told', async () => {
  const app = live();
  expect(await app.run({ query: async () => { throw new Error('sql 503: busy'); } })).toContain('sql 503: busy');
});

test('nothing is written without the right signature', async () => {
  const app = live(), body = JSON.stringify({ p: '/x' }), now = Date.now();
  const good = await signCheck(TOKEN, body, now);
  const status = async (header, b = body) => (await app.post(b, { 'x-store-check': header })).status;
  expect(await status('')).toBe(401);
  expect(await status('1')).toBe(401);
  expect(await status(await signCheck('another-token', body, now))).toBe(401);
  expect(await status(await signCheck(TOKEN, body, now - 6 * 60_000))).toBe(401);
  expect(await status(good, JSON.stringify({ p: '/y' }))).toBe(401);
  expect(app.stored).toEqual([]);
  expect(await status(good)).toBe(200);
  // A Worker without the token takes nothing, not even something signed with an empty one.
  const bare = live({ env: { CF_API_TOKEN: undefined } });
  expect((await bare.post(body, { 'x-store-check': good })).status).toBe(401);
  expect(bare.stored).toEqual([]);
});

test('the test record belongs to no site, whatever its body says', async () => {
  const app = live(), body = JSON.stringify({ d: 'flisk.sh', p: '/', um: 'org-profile', u: 'card-code' });
  await app.post(body, { 'x-store-check': await signCheck(TOKEN, body) });
  expect(app.stored.map((p) => p.indexes)).toEqual([[CHECK_SITE]]);
  expect((await addSite(app.env, 'odykyi', CHECK_SITE)).status).toBe(400);
});

test('every query names its sites, so none can read the test record', () => {
  const dir = new URL('../src/', import.meta.url);
  let queries = 0;
  for (const file of readdirSync(dir)) {
    for (const [line, first] of readFileSync(new URL(file, dir), 'utf8').matchAll(/FROM \$\{DATASET\}(?: WHERE (\w+|\$\{cond\}|`))?.*/g)) {
      if (first === '`' || first === '${cond}') continue; // withHidden adds a rule to a query that is there already
      if (file === 'trends.js') continue; // several sites in one query: the next test
      queries++;
      expect(`${file}: ${first} ${line.slice(0, 60)}`).toStartWith(`${file}: index1 `);
    }
  }
  expect(queries).toBeGreaterThan(8);
});

test('every query of the public trends list names a site in each of its choices', async () => {
  const asked = [];
  await trends(fakeEnv(), { cache: undefined, sql: async (q) => { asked.push(q); return []; } });
  expect(asked.length).toBeGreaterThan(0);
  for (const q of asked) {
    const choices = /FROM flisk_analytics WHERE [^()]*(?:\(\)[^()]*)?AND \((\(.*?\))\) GROUP BY/.exec(q)?.[1].split(' OR ') ?? [];
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) expect(c).toMatch(/^\(index1 = '[a-z.]+\.flisk\.si' AND [^()]*\)$/);
  }
});

test('the version with the most traffic is the live one', () => {
  expect(liveVersion('notice\n{"versions":[{"version_id":"a","percentage":10},{"version_id":"b","percentage":90}]}')).toBe('b');
});
