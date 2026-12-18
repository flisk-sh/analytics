import { test, expect } from 'bun:test';
import { siteStats, weeksOf } from '../src/stats.js';

const cache = () => ({ match: async () => undefined, put: async () => {} });

test('days are added up into weeks that start on Monday', () => {
  // 2026-12-14 is a Monday.
  const w = weeksOf([
    { t: '2026-12-13 00:00:00', v: '1', pv: '2', vs: '1' },
    { t: '2026-12-14 00:00:00', v: '3', pv: '4', vs: '3' },
    { t: '2026-12-20 00:00:00', v: '5', pv: '6', vs: '5' },
  ]);
  expect(w).toEqual([{ t: '2026-12-07 00:00:00', v: 1, pv: 2, vs: 1 }, { t: '2026-12-14 00:00:00', v: 8, pv: 10, vs: 8 }]);
});

test('12M never asks Analytics Engine for a WEEK unit, and still draws weeks', async () => {
  const asked = [];
  const sql = async (q) => {
    asked.push(q);
    if (/INTERVAL '\d+' WEEK/.test(q)) throw new Error('sql 422: Input was invalid: unsupported time unit: WEEK');
    if (q.includes('GROUP BY t')) return [{ t: new Date(Date.now() - 86400e3).toISOString().slice(0, 10) + ' 00:00:00', v: '4', pv: '6', vs: '5' }];
    return [{ pv: '6', uv: '4', visits: '5' }];
  };
  const out = await siteStats({}, 'flisk.sh', '12m', [], { sql, cache: cache() });
  expect(out.step).toBe('week');
  expect(out.series.length).toBeGreaterThan(50);
  expect(out.series.reduce((a, s) => a + s.v, 0)).toBe(4);
  expect(asked.some((q) => /WEEK/.test(q))).toBe(false);
});
