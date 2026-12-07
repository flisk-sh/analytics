import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { siteLogs } from '../src/stats.js';

// The page's own time parser, taken from the script it ships.
const source = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8').match(/^function when\(t\)\{.*\}$/m)[0];
const when = new Function(`${source};return when`)();

test('the event list can parse the time /api/logs sends, which already ends in Z', async () => {
  const sql = async () => [{ t: '2026-12-07 10:00:00' }];
  const [row] = await siteLogs({}, 'flisk.sh', {}, { sql, cache: undefined });
  expect(row.t).toBe('2026-12-07T10:00:00Z');
  expect(when(row.t).toISOString()).toBe('2026-12-07T10:00:00.000Z');
});

test('chart bucket times, with a space and no zone, are still read as UTC', () => {
  expect(when('2026-12-07 10:00:00').toISOString()).toBe('2026-12-07T10:00:00.000Z');
});
