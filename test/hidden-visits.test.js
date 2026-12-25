import { beforeEach, expect, test } from 'bun:test';
import { DATASET, FAKE_SOURCES, NOT_PROXY, hiddenFilter, resetHiddenCache, runSql, withHidden } from '../src/stats.js';
import { sqliteD1 } from './helpers.js';

beforeEach(() => resetHiddenCache());

const BEFORE = Date.parse('2026-12-18T23:11:14Z');
const envWith = (rows) => {
  const DB = sqliteD1();
  for (const r of rows) DB.db.query('INSERT INTO hidden_visits VALUES (?, ?, ?, ?, ?)').run(...r);
  return { DB, CF_ACCOUNT_ID: 'acc', CF_API_TOKEN: 't' };
};

test('no rule leaves every query as it is', async () => {
  const env = envWith([]);
  expect(await hiddenFilter(env)).toBe('');
  expect(withHidden('SELECT 1 FROM flisk_analytics WHERE x', '')).toBe('SELECT 1 FROM flisk_analytics WHERE x');
});

test("a rule hides that place and system on the owner's sites only, and only before its time", async () => {
  const env = envWith([['odykyi', 'Netherlands', 'Somewhere', 'macOS', BEFORE]]);
  const cond = await hiddenFilter(env);
  expect(cond).toBe("NOT (index1 IN ('flisk.sh', 'chat.flisk.si') AND blob4 = 'Netherlands' AND blob12 = 'Somewhere' AND blob6 = 'macOS' AND timestamp < toDateTime('2026-12-18 23:11:14'))");
  expect(cond).not.toContain('theirs.example');
});

test('every query that reads the dataset gets the rule, through runSql', async () => {
  const env = envWith([['odykyi', 'Netherlands', 'Somewhere', 'macOS', BEFORE]]);
  let sent = '';
  const fetchImpl = async (_u, o) => { sent = o.body; return new Response(JSON.stringify({ data: [] })); };
  await runSql(env, "SELECT a FROM flisk_analytics WHERE index1 = 'flisk.sh' UNION ALL SELECT b FROM flisk_analytics WHERE index1 = 'x'", fetchImpl);
  expect(sent.match(/FROM flisk_analytics WHERE NOT \(index1 IN/g)).toHaveLength(2);
});

test("a rule's text cannot break out of its string", async () => {
  const env = envWith([['odykyi', "Nether'lands", "x'); DROP TABLE --", 'mac\\OS', BEFORE]]);
  const cond = await hiddenFilter(env);
  expect(cond).toContain("blob4 = 'Nether''lands'");
  expect(cond).toContain("blob12 = 'x'') DROP TABLE --' AND");
  expect(cond).toContain("blob6 = 'macOS'");
});

test('a rule for someone who owns no site hides nothing', async () => {
  expect(await hiddenFilter(envWith([['nobody', 'Netherlands', 'Somewhere', 'macOS', BEFORE]]))).toBe('');
});

test('a forged referrer is left out of every query, with no rule in the database', async () => {
  let sent = '';
  const fetchImpl = async (_u, o) => { sent = o.body; return new Response(JSON.stringify({ data: [] })); };
  await runSql(envWith([]), "SELECT a FROM flisk_analytics WHERE index1 = 'flisk.sh'", fetchImpl);
  expect(FAKE_SOURCES).toContain('aocr.org');
  expect(sent).toBe(`SELECT a FROM flisk_analytics WHERE NOT (blob2 IN ('aocr.org')) AND ${NOT_PROXY} AND index1 = 'flisk.sh'`);
});

test('desktop Linux visits from a scraper network are left out; everybody else on it, and Linux elsewhere, stays', async () => {
  const { Database } = require('bun:sqlite');
  const db = new Database(':memory:');
  db.run('PRAGMA case_sensitive_like = ON'); // as in Analytics Engine
  db.run(`CREATE TABLE ${DATASET} (index1, blob1, blob2, blob6, blob7, blob19)`);
  const add = (name, network, { os = 'Linux', device = 'Desktop', source = 'Direct / None' } = {}) => db.query(`INSERT INTO ${DATASET} VALUES ('flisk.sh', ?, ?, ?, ?, ?)`).run(name, source, os, device, network);
  for (const n of ['AS6079 UAB code200', 'AS2856 Code200', 'AS30058 code200 UAB', 'AS1 Bright Data, Ltd', 'AS10753 EGIHosting', 'AS11878 Cloudfanatic.NET', 'AS30781 Core IP Solutions LLC', 'AS7922 AviationAI', 'AS1 Aviation RE LLC', 'AS50304 Subnet Digital LLC', 'AS1 Wookra, LLC', 'AS1 Ace Data Centers II, L.L.C.', 'AS3257 RCN', 'AS4637 RCN']) add(`bot ${n}`, n);
  add('iphone', 'AS50304 Subnet Digital LLC', { os: 'iOS', device: 'Mobile' });
  add('mac', 'AS3257 RCN', { os: 'macOS' });
  add('from a link', 'AS3257 RCN', { source: 'Hacker News' });
  add('linux at home', 'AS7922 Comcast Cable Communications, LLC');
  add('customer of RCN', 'AS6079 RCN');
  add('before networks were stored', '');
  let kept;
  const fetchImpl = async (_u, o) => { kept = db.query(o.body).all().map((r) => r.k); return Response.json({ data: [] }); };
  await runSql(envWith([]), `SELECT blob1 AS k FROM ${DATASET} WHERE index1 = 'flisk.sh'`, fetchImpl);
  expect(kept).toEqual(['iphone', 'mac', 'from a link', 'linux at home', 'customer of RCN', 'before networks were stored']);
});
