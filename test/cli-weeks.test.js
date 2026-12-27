// /cli-weeks and the totals behind it (docs/adr/0023).
import { expect, test } from 'bun:test';
import { auth } from '../src/auth.js';
import { handleCliCount, isoWeek } from '../src/cli-count.js';
import { cliWeeks, cliWeeksPage, mondayOf } from '../src/cli-weeks.js';
import { handle } from '../src/index.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const NOW = Date.parse('2027-01-20T10:00:00Z'); // 2027-W03
const send = (env, week, healthyStacks) => handleCliCount(new Request('https://analytics.flisk.si/cli', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ week, healthyStacks }) }), env, NOW);
const as = async (env, login) => handle(new Request('https://analytics.flisk.si/cli-weeks', { headers: login ? { cookie: (await auth.cookie(env, { login, id: 1 })).split(';')[0] } : {} }), env);

test('counts add up per week, and a week that nobody sent is 0', async () => {
  const env = fakeEnv({ DB: sqliteD1() });
  for (const [week, n] of [['2026-W53', 2], ['2026-W53', 3], ['2026-W51', 1]]) expect((await send(env, week, n)).status).toBe(204);
  expect((await send(env, '2026-W53', 101)).status).toBe(400);
  expect((await cliWeeks(env, NOW)).map((w) => [w.week, w.stacks, w.computers])).toEqual([['2027-W02', 0, 0], ['2027-W01', 0, 0], ['2026-W53', 5, 2], ['2026-W52', 0, 0], ['2026-W51', 1, 1]]);
});

test('a database that does not answer loses no record and refuses no CLI', async () => {
  const env = fakeEnv({ DB: { prepare() { throw new Error('daily limit'); } } });
  expect((await send(env, '2026-W53', 2)).status).toBe(204);
  expect(env.points.length).toBe(1);
  expect(cliWeeksPage('odykyi', null)).toContain('Could not load the numbers');
});

test('a week starts on its Monday', () => {
  for (const [week, day] of [['2026-W53', '2026-12-28'], ['2027-W01', '2027-01-04'], ['2025-W01', '2024-12-30']]) expect(new Date(mondayOf(week)).toISOString()).toBe(`${day}T00:00:00.000Z`);
  for (let t = Date.parse('2024-01-01'); t < Date.parse('2030-01-01'); t += 7 * 864e5) expect(mondayOf(isoWeek(t))).toBe(t);
});

test("only Flisk's own people see the page", async () => {
  const env = fakeEnv({ DB: sqliteD1(), OPEN_SIGN_IN: '1' });
  const empty = await as(env, 'odykyi');
  expect(empty.status).toBe(200);
  expect(await empty.text()).toContain('No week has come in yet');
  env.DB.db.query('INSERT INTO cli_weeks VALUES (?, 1234, 7)').run(isoWeek(Date.now() - 7 * 864e5));
  const page = await (await as(env, 'odykyi')).text();
  expect(page).toContain('<b>1,234</b><span>healthy stacks</span>');
  expect(page).toContain('<b>7</b><span>computers</span>');
  const other = await as(env, 'ada');
  expect(other.status).toBe(404);
  expect(await other.text()).not.toContain('1,234');
  expect(await (await as(env)).text()).not.toContain('1,234');
});
