import { expect, test } from 'bun:test';
import { MAX_STEPS, signalsOf, stuckJourneys } from '../src/journeys.js';
import { stuckVisitors } from '../src/stats.js';

const at = (min, sec = 0) => `2026-12-19 07:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
const row = (min, over = {}) => ({ site: 'flisk.sh', visitor: 'abcdef123456', t: at(min), kind: '', path: '/docs/quickstart/', target: '', source: 'Direct / None', country: 'United States', city: 'San Mateo', browser: 'Chrome', os: 'Windows', ...over });

test('the same page again and again is a stuck visit, with its steps in order', () => {
  const [v] = stuckJourneys([row(9), row(3), row(5), row(1), row(14, { kind: 'click', target: 'chat.flisk.si', path: '/docs/faq/' })]);
  expect(v.visitor).toBe('abcdef');
  expect(v.place).toBe('San Mateo, United States');
  expect(v.signals.map((s) => s.code)).toEqual(['same_page_again', 'looked_for_help']);
  expect(v.signals[0].detail).toBe('/docs/quickstart/ opened 4 times in 15 minutes');
  expect(v.steps.map((s) => s.t)).toEqual([1, 3, 5, 9, 14].map((m) => at(m).replace(' ', 'T') + 'Z'));
  expect(v.minutes).toBe(13);
});

test('a visitor who said they are stuck shows up even after seconds', () => {
  const [v] = stuckJourneys([row(1), row(1, { t: at(1, 5), kind: 'event', target: 'qs_s1_stuck_windows' })]);
  expect(v.signals).toEqual([{ code: 'said_stuck', detail: 'qs_s1_stuck_windows' }]);
});

test('the same button three times counts', () => {
  const press = (m) => row(m, { kind: 'event', target: 'nav_start_free' });
  expect(signalsOf([press(1), press(2), press(3)].map((r) => ({ ...r, kind: 'event' }))).map((s) => s.code)).toEqual(['same_button_again']);
});

test('an ordinary visit, one weak sign, or a burst of seconds is not stuck', () => {
  expect(stuckJourneys([row(1), row(2, { path: '/' })])).toEqual([]);
  expect(stuckJourneys([row(1, { path: '/docs/faq/' }), row(5, { path: '/' })])).toEqual([]);
  expect(stuckJourneys([0, 1, 2, 3].map((s) => row(1, { t: at(1, s) })))).toEqual([]);
});

test('a page reloaded every 20 minutes is a script or an open tab, not a stuck visitor', () => {
  expect(stuckJourneys([1, 21, 41].flatMap((m) => [row(m, { path: '/' }), row(m + 1, { path: '/' })]))).toEqual([]);
});

test('coming back to a list after each link is browsing, not being stuck', () => {
  const trip = (m) => [row(m, { path: '/' }), row(m, { t: at(m, 30), path: '/', kind: 'click', target: 'example.com' })];
  expect(stuckJourneys([1, 3, 5, 7, 9].flatMap(trip))).toEqual([]);
});

test('the same visitor hash on two sites is two visits, and steps are capped', () => {
  const many = (site) => Array.from({ length: 70 }, (_, i) => row(Math.floor(i / 2), { site, t: at(Math.floor(i / 2), i % 2) }));
  const out = stuckJourneys([...many('flisk.sh'), ...many('flisk.si')]);
  expect(out.map((v) => v.site).sort()).toEqual(['flisk.sh', 'flisk.si']);
  expect(out[0].steps).toHaveLength(MAX_STEPS);
});

test('one read covers every site, and bad domains never reach the SQL', async () => {
  const asked = [];
  const out = await stuckVisitors({}, ['flisk.si', 'flisk.sh', "x'.y"], { days: 99 }, { sql: async (q) => { asked.push(q); return [row(1), row(3), row(5), row(9)]; }, cache: null });
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("index1 IN ('flisk.sh','flisk.si')");
  expect(asked[0]).toContain("INTERVAL '7' DAY");
  expect(out.days).toBe(7);
  expect(out.truncated).toBe(false);
  expect(out.visitors).toHaveLength(1);
});

test('a login with no sites reads nothing', async () => {
  expect(await stuckVisitors({}, [], {}, { sql: async () => { throw new Error('no'); }, cache: null })).toEqual({ days: 7, truncated: false, lastStored: null, quietHours: 0, issues: [], visitors: [] });
});
