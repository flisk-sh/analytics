import { test, expect } from 'bun:test';
import { worthCommitting } from '../docs/bench/north-star-changed.mjs';

const old = { value: 992, baseline: 1285, measuredAt: '2026-12-19T08:00:00.000Z' };
const now = Date.parse('2026-12-20T08:00:00.000Z');

test('a new size on either side is committed, the same sizes are not', () => {
  expect(worthCommitting(old, { ...old, value: 990 }, now)).toBe(true);
  expect(worthCommitting(old, { ...old, baseline: 1300 }, now)).toBe(true);
  expect(worthCommitting(old, { ...old, measuredAt: '2026-12-20T08:00:00.000Z' }, now)).toBe(false);
});

test('a month-old number is committed again, well before GEL calls it stale', () => {
  expect(worthCommitting(old, old, Date.parse('2027-01-19T09:00:00.000Z'))).toBe(true);
  expect(worthCommitting(null, old, now)).toBe(true);
  expect(worthCommitting({}, old, now)).toBe(true);
  expect(worthCommitting({ value: 992, baseline: 1285 }, old, now)).toBe(true);
});
