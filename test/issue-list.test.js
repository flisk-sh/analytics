// The Issues list over 30 days (docs/adr/0016). The queries run on SQLite, with the few words that Analytics Engine writes differently.
import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { issueList } from '../src/issue-list.js';
import { issuesOf, peopleOf } from '../src/issues.js';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const at = (days, seconds = 0) => new Date(NOW - days * 864e5 + seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
const COLS = ['index1', 'timestamp', 'blob1', 'blob4', 'blob5', 'blob6', 'blob7', 'blob8', 'blob9', 'blob12', 'blob14', 'blob15', 'blob19'];
const visit = (visitor, t, over = {}) => ({ index1: 'flisk.sh', timestamp: t, blob1: '/docs/', blob4: 'Poland', blob5: 'Firefox', blob6: 'Linux', blob7: 'Desktop', blob8: visitor, blob9: visitor, blob12: 'Gdynia', blob14: '', blob15: '', blob19: `AS1 ${visitor}`, ...over });
const press = (visitor, t, name, over = {}) => visit(visitor, t, { blob14: 'event', blob15: name, ...over });

function engine(rows) {
  const db = new Database(':memory:'), asked = [];
  db.run(`CREATE TABLE flisk_analytics (${COLS.join(', ')})`);
  const add = db.prepare(`INSERT INTO flisk_analytics VALUES (${COLS.map(() => '?').join(', ')})`);
  db.transaction(() => { for (const r of rows) add.run(...COLS.map((c) => r[c])); })();
  return { asked, sql: async (q) => {
    asked.push(q);
    return db.query(q.replace(/NOW\(\) - INTERVAL '(\d+)' DAY/g, (_, d) => `'${at(d)}'`).replace(/toStartOfInterval\(timestamp, INTERVAL '1' HOUR\)/g, "substr(timestamp, 1, 13) || ':00:00'").replace(/COUNT\(\)/g, 'COUNT(*)').replace(/\bIF\(/g, 'IIF(')).all();
  } };
}
const read = (rows, opts, list = ['flisk.sh']) => { const e = engine(rows); return issueList({}, list, opts, { sql: e.sql, cache: null, now: NOW }).then((out) => ({ ...out, asked: e.asked })); };

const NOWHERE = (visitor, day) => [visit(visitor, at(day)), press(visitor, at(day, 10), 'nav_start'), visit(visitor, at(day, 11))];
const AGAIN = (visitor, day, over) => [0, 60, 120, 180].map((x) => visit(visitor, at(day, x), { blob1: '/watch', ...over }));

test('an issue of 28 days ago is found behind 20,000 newer records', async () => {
  const crowd = Array.from({ length: 20_000 }, (_, i) => visit((i + 1e6).toString(16), at(i / 1000, 1), { blob1: `/page-${i % 50}` }));
  const out = await read([...NOWHERE('a1', 28), ...crowd]);
  expect(out.issues.map((i) => [i.code, i.what, i.people, i.recent])).toEqual([['button_goes_nowhere', 'nav_start', 1, 0]]);
  expect([out.days, out.truncated, out.asked.length]).toEqual([30, false, 2]);
  expect((await read([...NOWHERE('a1', 28), ...crowd], { days: 7 })).issues).toEqual([]);
});

test('the query leaves out nobody whom the rules would find', async () => {
  const rows = [...NOWHERE('a1', 2), ...AGAIN('a2', 3), press('a3', at(4), 'install_fail'), press('a4', at(5), 'said_stuck'), ...[0, 20, 40].map((x) => press('a5', at(6, x), 'copy')),
    ...['a6', 'a7'].flatMap((v) => [visit(v, at(9)), visit(v, at(9, 30), { blob1: '/faq/' })]), press('a8', at(1), 'ready'), visit('a9', at(1))];
  const all = issuesOf(rows.map((r) => ({ site: r.index1, t: r.timestamp, kind: r.blob14, path: r.blob1, target: r.blob15, visitor: r.blob8, sid: r.blob9 })));
  const out = await read(rows);
  expect(all.map((i) => i.code).sort()).toEqual(['button_goes_nowhere', 'failed', 'failed', 'looked_for_help', 'page_again', 'pressed_again']);
  expect(out.issues.map(({ recent, ...i }) => i)).toEqual(all);
  // Nobody without a sign is read.
  expect(out.asked[1]).not.toContain("'a9'");
  expect(out.asked[1]).not.toContain("'a8'");
});

test('a person who comes back on three days is one person, three networks are three', async () => {
  const same = { blob19: 'AS1 Home' };
  const back = await read([...AGAIN('b1', 1, same), ...AGAIN('b2', 2, same), ...AGAIN('b3', 20, same)]);
  expect(back.issues.map((i) => [i.people, i.recent])).toEqual([[1, 1]]);
  expect((await read([...AGAIN('b1', 1), ...AGAIN('b2', 2), ...AGAIN('b3', 20)])).issues.map((i) => [i.people, i.recent])).toEqual([[3, 2]]);
  // Without a network name nothing says that it is the same person.
  expect((await read([...AGAIN('b1', 1, { blob19: '' }), ...AGAIN('b2', 2, { blob19: '' })])).issues[0].people).toBe(2);
  expect(peopleOf([{ who: 'x', day: '1' }, { who: 'x', day: '1' }, { who: 'x', day: '2' }])).toBe(2);
});

test('it says when it could not read everything, and asks nothing without a site', async () => {
  const many = Array.from({ length: 901 }, (_, i) => press((i + 1e6).toString(16), at(1, i), 'x_fail'));
  expect((await read(many)).truncated).toBe(true);
  expect((await read(many)).asked).toHaveLength(7);
  expect((await read(many.slice(1))).truncated).toBe(false);
  expect(await read([], {}, ["x'.y"])).toEqual({ days: 30, truncated: false, issues: [], asked: [] });
});

test('with hours it says when something was last stored, also by a visitor without a problem', async () => {
  const out = await read([visit('c1', at(0, -3600)), visit('c2', at(0, -6 * 3600))], { days: 7, hours: true });
  expect([out.lastStored, out.quietHours, out.issues]).toEqual(['2026-12-26T11:00:00Z', 5, []]);
});
