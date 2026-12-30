// A crawler is also found by what it does (docs/adr/0037).
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { crawlerCount, crawlerSql, findCrawlers, notCrawlers, resetCrawlers } from '../src/crawlers.js';
import { DATASET, runSql } from '../src/stats.js';
import { fakeCache } from './helpers.js';

beforeEach(() => resetCrawlers());
// What this file finds must not stay for the next test file.
afterEach(() => resetCrawlers());

const table = () => {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE ${DATASET} (index1, timestamp, blob2, blob6, blob7, blob12, blob14, blob19)`);
  const add = (network, sites, n, source = 'Direct / None', os = 'Linux', day = '2026-12-29') => {
    for (let i = 0; i < n; i++) db.query(`INSERT INTO ${DATASET} VALUES (?,?,?,?,'Desktop','Ljubljana','',?)`).run(`s${i % sites}.example`, `${day} 19:00:00`, source, os, network);
  };
  return { db, add };
};
// SQLite has neither toStartOfInterval nor NOW.
const lite = (q) => q.replace(/toStartOfInterval\(timestamp, INTERVAL '1' DAY\)/, 'substr(timestamp, 1, 10)').replace(/ AND timestamp > NOW\(\) - INTERVAL '90' DAY/, '').replaceAll('IF(', 'IIF(').replace('COUNT()', 'COUNT(*)').replace(/toDateTime\(('[^']*')\)/g, '$1');

test('many pages from nowhere on several websites are a crawler; a person who clicks, one website or few pages are not', () => {
  const { db, add } = table();
  add('AS1 Crawler', 3, 30);
  add('AS2 One Site', 2, 60);
  add('AS3 Few Pages', 3, 29);
  add('AS4 Person', 3, 30); add('AS4 Person', 3, 10, 'Same site');
  add('AS5 Windows', 3, 60, 'Direct / None', 'Windows');
  expect(db.query(lite(crawlerSql(DATASET, '1 = 1'))).all().map((r) => r.network)).toEqual(['AS1 Crawler']);
});

test('only the crawler day, network and city are left out, and only pages from nowhere', () => {
  const { db, add } = table();
  add("AS1 O'Net & Co", 3, 2);
  add("AS1 O'Net & Co", 3, 1, 'GitHub');
  add("AS1 O'Net & Co", 3, 4, 'Direct / None', 'Linux', '2026-12-28');
  add('AS9 Home', 3, 8);
  const cond = notCrawlers([{ network: "AS1 O'Net & Co", city: 'Ljubljana', day: '2026-12-29' }], "blob2 IN ('Direct / None', 'Same site')");
  expect(db.query(lite(`SELECT COUNT(*) AS n FROM ${DATASET} WHERE 1 = 1${cond}`)).get().n).toBe(13);
});

test('crawlers that do not fit in the query are left counted, the newest first', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ network: `AS${i} x`, city: 'c', day: '2026-12-29' }));
  const cond = notCrawlers(rows, '1 = 1', 600);
  expect(cond.length).toBeLessThanOrEqual(600);
  expect(cond).toContain("'AS0 x'");
  expect(notCrawlers(rows, '1 = 1', 0)).toBe('');
});

test('they are looked for once an hour, and a failed look does not break the numbers', async () => {
  const cache = fakeCache();
  let asked = 0;
  const ask = async () => { asked++; return [{ network: 'AS1 x', city: 'c', day: '2026-12-29 00:00:00' }]; };
  const now = Date.parse('2026-12-30T00:00:00Z');
  await findCrawlers('q', ask, { cache, now });
  await findCrawlers('q', ask, { cache, now: now + 60_000 });
  expect(asked).toBe(1);
  expect(crawlerCount()).toBe(1);
  resetCrawlers();
  expect(await findCrawlers('q', async () => { throw new Error('no'); }, { cache: fakeCache(), now })).toEqual([]);
  expect(crawlerCount()).toBeNull();
});

test('a read of the numbers leaves them out', async () => {
  const saved = globalThis.caches;
  globalThis.caches = { default: fakeCache() };
  const sent = [];
  const fetchImpl = async (_, init) => {
    sent.push(init.body);
    return Response.json({ data: init.body.includes('HAVING direct') ? [{ network: 'AS1 x', city: 'c', day: '2026-12-29 00:00:00' }] : [] });
  };
  await runSql({}, `SELECT 1 FROM ${DATASET} WHERE index1 = 'flisk.sh'`, fetchImpl);
  globalThis.caches = saved;
  expect(sent).toHaveLength(2);
  expect(sent[1]).toContain("blob19 = 'AS1 x'");
  expect(sent[1].length).toBeLessThan(10_000);
});
