import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { fakeCache } from './helpers.js';
import { FIRST, fillBuckets, runSql, fillSeries, resolveWindow, siteLogs, sitesOverview, siteStats, validDomain } from '../src/stats.js';

const day = (n, now) => new Date(now - n * 86400e3).toISOString().slice(0, 10) + ' 00:00:00';

test('empty days are filled with zero so the chart has no holes', () => {
  const now = Date.UTC(2026, 10, 13, 15);
  const s = fillSeries([{ t: day(0, now), v: '7' }, { t: day(2, now), v: 3 }], '7d', now);
  expect(s).toHaveLength(7);
  expect(s.at(-1).v).toBe(7);
  expect(s.at(-3).v).toBe(3);
  expect(s.at(-2).v).toBe(0);
});

test('site stats: the nine overview queries, then one per panel, and a second call is served from cache', async () => {
  const seen = [];
  const sql = async (q) => {
    seen.push(q);
    if (q.includes('GROUP BY k')) return [{ k: 'GitHub', v: '5' }];
    if (q.includes('GROUP BY t')) return [];
    if (q.startsWith('SELECT SUM(n) AS v')) return [{ v: '6' }];
    if (q.includes('FROM (SELECT')) return [{ sessions: '10', bounces: '4', dur: '132' }];
    if (q.includes("INTERVAL '5' MINUTE")) return [{ v: '3' }];
    return [{ pv: '65', visits: '9' }];
  };
  const cache = fakeCache();
  const out = await siteStats({}, 'flisk.sh', '30d', ['sources'], { sql, cache });
  expect(out.current).toEqual({ visitors: 6, visits: 9, pageviews: 65, viewsPerVisit: 7.22, bounceRate: 40, duration: 132 });
  expect(out.live).toBe(3);
  expect(out.panels.sources).toEqual([{ k: 'GitHub', v: 5 }]);
  expect(seen).toHaveLength(10);
  await siteStats({}, 'flisk.sh', '30d', ['sources'], { sql, cache });
  expect(seen).toHaveLength(10); // all cached
  await siteStats({}, 'flisk.sh', '30d', ['sources', 'pages'], { sql, cache });
  expect(seen).toHaveLength(11); // only the new panel asked
  expect(seen.every((q) => q.includes("index1 = 'flisk.sh'") || q.includes('FROM ('))).toBe(true);
});

test('a refused subquery shows dashes for bounce and duration instead of failing', async () => {
  const sql = async (q) => { if (q.includes('AS bounces')) throw new Error('nope'); if (q.includes('GROUP BY t')) return []; return [{ pv: 1, uv: 1, visits: 1, v: 0 }]; };
  const out = await siteStats({}, 'flisk.sh', 'today', [], { sql, cache: fakeCache() });
  expect(out.current.bounceRate).toBeNull();
  expect(out.current.duration).toBeNull();
});

test('no visits or sessions is no data: views per visit and duration are null, not 0', async () => {
  const sql = async (q) => { if (q.includes('FROM (SELECT')) return [{ sessions: '0', bounces: '0', dur: null }]; if (q.includes('GROUP BY t')) return []; return [{ pv: null, uv: '0', visits: '0' }]; };
  const out = await siteStats({}, 'flisk.sh', 'today', [], { sql, cache: fakeCache() });
  expect(out.current).toEqual({ visitors: 0, visits: 0, pageviews: 0, viewsPerVisit: null, bounceRate: null, duration: null });
});

test('a domain that could break out of the SQL string is refused before any query', async () => {
  let asked = 0;
  const sql = async () => { asked++; return []; };
  for (const bad of ["x' OR '1'='1", 'a b.com', 'nodot', '', "flisk.sh'--"]) {
    expect(validDomain(bad)).toBe(false);
    expect(await siteStats({}, bad, '30d', [], { sql, cache: fakeCache() })).toBeNull();
  }
  expect(await siteStats({}, 'flisk.sh', 'forever', [], { sql, cache: fakeCache() })).toBeNull();
  expect(asked).toBe(0);
});

test('the sites page asks for every site at once: one query each for the days and the total of this month and the month before, languages, served paths and bounces', async () => {
  const now = Date.now();
  let n = 0;
  const sql = async (q) => { n++; return [q.includes("<= NOW() - INTERVAL '30'") ? { site: 'flisk.sh', t: day(45, now), v: '2' } : { site: 'flisk.sh', t: day(0, now), v: '4' }]; };
  const out = await sitesOverview({}, ['flisk.sh', 'chat.flisk.si'], { sql, cache: fakeCache() });
  expect(n).toBe(7); // not one per site
  expect(out.find((s) => s.domain === 'flisk.sh')).toMatchObject({ total: 4, previous: 2, change: 100 });
  expect(out.find((s) => s.domain === 'chat.flisk.si')).toMatchObject({ total: 0, change: null });
  expect(out[0].days).toHaveLength(30);
});

test('the sites page lists sites with no visits in plain code-unit order, not numeric or locale order', async () => {
  const sql = async () => [];
  const domains = ['9.example.com', 'b.example.com', '10.example.com', 'a.example.com'];
  const out = await sitesOverview({}, domains, { sql, cache: fakeCache() });
  // Default sort() puts "10" before "9"; numeric collation would put "9" first.
  expect(out.map((s) => s.domain)).toEqual(['10.example.com', '9.example.com', 'a.example.com', 'b.example.com']);
});

test('the themes panel reads blob13, skips empty themes and is accepted like campaigns', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return q.includes('GROUP BY k') ? [{ k: 'ivory', v: '4' }] : q.includes('GROUP BY t') ? [] : q.includes('FROM (SELECT') ? [] : [{ pv: '1', uv: '1', visits: '1', v: '1' }]; };
  const out = await siteStats({}, 'chat.flisk.si', '7d', ['themes', 'campaigns'], { sql, cache: fakeCache() });
  expect(out.panels.themes).toEqual([{ k: 'ivory', v: 4 }]);
  const q = seen.find((x) => x.includes('blob13 AS k'));
  expect(q).toContain("blob13 != ''");
});

test('resolveWindow: presets, custom windows rounded to hours, auto step, the by override and bad input', () => {
  const now = Date.UTC(2026, 10, 17, 12, 30);
  expect(resolveWindow({ range: '7d' }, now).step).toBe('DAY');
  expect(resolveWindow({ range: '7d', by: 'hour' }, now).count).toBe(168);
  expect(resolveWindow({ range: 'nope' }, now)).toBeNull();
  const h = resolveWindow({ from: Date.UTC(2026, 10, 15, 3, 20), to: Date.UTC(2026, 10, 16, 5, 10) }, now);
  expect(h.step).toBe('HOUR');
  expect(h.from).toBe(Date.UTC(2026, 10, 15, 3));
  expect(h.to).toBe(Date.UTC(2026, 10, 16, 6));
  expect(h.count).toBe(27);
  expect(resolveWindow({ from: now - 60 * 86400e3, to: now }, now).step).toBe('DAY');
  expect(resolveWindow({ from: now - 200 * 86400e3, to: now }, now).step).toBe('WEEK');
  expect(resolveWindow({ from: now, to: now - 86400e3 }, now)).toBeNull();
  expect(resolveWindow({ from: now - 500 * 86400e3, to: now }, now)).toBeNull();
  expect(resolveWindow({ range: '12m', by: 'hour' }, now).step).not.toBe('HOUR'); // too many buckets, coarsened
});

test('fillBuckets carries visitors, visits and pageviews per bucket', () => {
  const now = Date.UTC(2026, 10, 17, 12);
  const s = fillBuckets([{ t: '2026-11-17 12:00:00', v: '4', pv: '9', vs: '5' }], 'HOUR', 3, now);
  expect(s).toHaveLength(3);
  expect(s.at(-1)).toMatchObject({ v: 4, pv: 9, vs: 5 });
  expect(s[0]).toMatchObject({ v: 0, pv: 0, vs: 0 });
});

test('weekly buckets keep Monday labels even in weeks without traffic', () => {
  const friday = Date.UTC(2027, 0, 8, 12);
  const rows = [{ t: '2026-12-21 00:00:00', v: 2 }, { t: '2027-01-04 00:00:00', v: 5 }];
  expect(fillBuckets(rows, 'WEEK', 3, friday).map(({ t, v }) => [t, v])).toEqual([
    ['2026-12-21 00:00:00', 2],
    ['2026-12-28 00:00:00', 0],
    ['2027-01-04 00:00:00', 5],
  ]);
});

test('a weekly window includes both partial weeks but excludes a Monday end boundary', () => {
  const from = Date.UTC(2027, 0, 3, 23);
  const monday = Date.UTC(2027, 0, 4);
  const to = monday + 3600e3;
  expect(resolveWindow({ from, to, by: 'week' }, to).count).toBe(2);
  expect(resolveWindow({ from, to: monday, by: 'week' }, to).count).toBe(1);
});

test('the yearly series covers the oldest partial week', () => {
  const friday = Date.UTC(2027, 0, 8, 12);
  const series = fillSeries([{ t: '2026-01-05 00:00:00', v: 3 }], '12m', friday);
  expect(series).toHaveLength(53);
  expect(series[0]).toMatchObject({ t: '2026-01-05 00:00:00', v: 3 });
});

test('siteLogs: newest events, kind filter, limit clamp, cache, bad domain', async () => {
  const seen = [];
  const sql = async (q) => { seen.push(q); return [{ t: '2026-11-17 10:00:00', kind: 'click', path: '/', target: 'x.com/a', source: 'GitHub', country: 'DE', city: 'Berlin', browser: 'Chrome', os: 'macOS', device: 'Desktop', visitor: 'abcdef0123456789' }]; };
  const cache = fakeCache();
  const ev = await siteLogs({}, 'flisk.sh', { limit: 9999, kind: 'click' }, { sql, cache });
  expect(ev[0]).toMatchObject({ t: '2026-11-17T10:00:00Z', kind: 'click', target: 'x.com/a', visitor: 'abcdef' });
  expect(seen[0]).toContain("blob14 = 'click'");
  expect(seen[0]).toContain('LIMIT 200');
  await siteLogs({}, 'flisk.sh', { limit: 9999, kind: 'click' }, { sql, cache });
  expect(seen).toHaveLength(1);
  expect(await siteLogs({}, "x'; DROP", {}, { sql, cache })).toBeNull();
});

test('runSql does not retry: a rejected query throws with the original answer', async () => {
  const f = async () => new Response('bad query', { status: 400 });
  await expect(runSql({}, 'SELECT 1', f)).rejects.toThrow('sql 400: bad query');
});

// flisk.sh showed "Visit duration 243m 13s" next to an 87% bounce rate. A visit was last pageview minus first for each
// session id, with no limit: a tab left open for days was a days-long visit, and every visitor whose browser keeps no
// sessionStorage sent the same empty id, so all of them were one visit spanning the whole window.
test('visit duration skips the empty session id and counts at most 30 minutes a visit', async () => {
  let sub = '';
  const sql = async (q) => { if (q.includes('FROM (SELECT')) { sub = q; return [{ sessions: '4', bounces: '3', dur: '45' }]; } if (q.includes('GROUP BY t')) return []; return [{ pv: 5, uv: 4, visits: 4 }]; };
  const out = await siteStats({}, 'flisk.sh', '7d', [], { sql, cache: fakeCache() });
  expect(sub).toContain("blob9 != ''");
  expect(sub).toContain('IF(dur > 1800, 1800, dur)');
  expect(sub).not.toMatch(/AVG\(dur\)/);
  expect(out.current.duration).toBe(45);
});

test('the dashboard and the MCP tool say what visit duration is: an average, at most 30 minutes a visit', async () => {
  const { dashboardPage } = await import('../src/ui.js');
  const { TOOLS } = await import('../src/mcp.js');
  expect(dashboardPage('me', 'flisk.sh')).toContain('Average, at most 30 min a visit');
  expect(TOOLS.find((t) => t.name === 'site_stats').description).toContain('duration (average seconds a visit, each visit counted at most 30 minutes)');
});

test('landings and arrivals: one read gives the first pages, the sources and the totals', async () => {
  const seen = [];
  const sql = async (q) => {
    seen.push(q);
    if (q.includes('argMin')) return [
      { page: '/', source: 'GitHub', visits: '6', one: '5', quiet: '2' },
      { page: '/', source: 'Direct / None', visits: '4', one: '4', quiet: '4' },
      { page: '/docs/', source: 'GitHub', visits: '3', one: '1', quiet: '1' },
    ];
    return [];
  };
  const out = await siteStats({}, 'flisk.sh', '30d', ['landings', 'arrivals'], { sql, cache: fakeCache() });
  expect(out.panels.landings).toEqual([{ k: '/', v: 10, one: 9, quiet: 6, n: '9 of 10 left' }, { k: '/docs/', v: 3, one: 1, quiet: 1, n: '1 of 3 left' }]);
  expect(out.panels.arrivals.map((x) => [x.k, x.v, x.one])).toEqual([['GitHub', 9, 6], ['Unknown', 4, 4]]);
  expect(out.entries).toEqual({ visits: 13, one: 10, quiet: 7 });
  const asked = seen.filter((q) => q.includes('argMin'));
  expect(asked).toHaveLength(1);
  // Clicks and events belong to the visit, so this read must not be limited to pageviews. A visit with none (a reload) is no visit.
  expect(asked[0]).not.toContain("AND blob14 = ''");
  expect(asked[0]).toContain('WHERE pv > 0');
});

test('when the store refuses the read for landings, the rest of the page still works', async () => {
  const sql = async (q) => { if (q.includes('argMin')) throw new Error('nope'); if (q.includes('FROM (SELECT blob9')) return [{ sessions: '4', bounces: '3', dur: '9' }]; return []; };
  const out = await siteStats({}, 'flisk.sh', '30d', ['landings', 'insights'], { sql, cache: fakeCache() });
  expect(out.current.bounceRate).toBe(75);
  expect(out.panels.landings).toEqual([]);
  expect(out.entries).toBeNull();
  expect(out.insights).not.toBeNull();
});

test('the bounce rate still counts one page view and nothing else: a click does not make it lower', async () => {
  let sub = '';
  const sql = async (q) => { if (q.includes('AS bounces')) { sub = q; return [{ sessions: '10', bounces: '9', dur: '0' }]; } return []; };
  const out = await siteStats({}, 'flisk.sh', '30d', [], { sql, cache: fakeCache() });
  expect(sub).toContain("blob14 = ''");
  expect(out.current.bounceRate).toBe(90);
  expect('entries' in out).toBe(false);
});

test('landings: the SQL itself counts first pages, bounces and quiet visits right', async () => {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE flisk_analytics (index1, timestamp, blob1, blob2, blob9, blob14, _sample_interval)');
  const add = (sid, t, path, source, kind = '') => db.query('INSERT INTO flisk_analytics VALUES (?,?,?,?,?,?,1)').run('flisk.sh', t, path, source, sid, kind);
  add('reads-on', 1, '/home', 'Same site'); add('reads-on', 1, '/', 'GitHub'); add('reads-on', 5, '/docs/', 'Direct / None');
  add('clicks-out', 1, '/', 'GitHub'); add('clicks-out', 9, '/', 'Direct / None', 'click');
  add('same-second', 1, '/', 'Direct / None', 'event'); add('same-second', 1, '/', 'Google');
  add('leaves', 1, '/', 'Google');
  add('reloads', 1, '/', 'Direct / None', 'event');
  add('', 1, '/', 'Google');
  // SQLite has no argMin. With one MIN in a query, its bare columns come from that same row, which is what argMin does.
  const sql = async (q) => (q.includes('argMin')
    ? db.query(q.replaceAll(FIRST, 'FIRST').replace(/argMin\((blob\d+), FIRST\)/g, '$1').replace('SELECT blob9 AS sid,', "SELECT blob9 AS sid, MIN(IF(blob14 = '', timestamp + IF(blob2 = 'Same site', 1, 0), 4294967295)) AS t0,").replaceAll('IF(', 'IIF(').replace(/ AND timestamp > NOW\(\) - INTERVAL '30' DAY/, '')).all()
    : []);
  const out = await siteStats({}, 'flisk.sh', '30d', ['landings', 'arrivals'], { sql, cache: fakeCache() });
  expect(out.entries).toEqual({ visits: 4, one: 3, quiet: 1 });
  expect(out.panels.landings.map((x) => [x.k, x.v, x.one, x.quiet])).toEqual([['/', 4, 3, 1]]);
  expect(out.panels.arrivals.map((x) => [x.k, x.v, x.one, x.quiet])).toEqual([['GitHub', 2, 1, 0], ['Google', 2, 2, 1]]);
});

test('the sites list carries each site\'s bounce rate, and none for a site without visits', async () => {
  const sql = async (q) => (q.includes('AS bounces') ? [{ site: 'a.com', sessions: 8, bounces: 6 }] : []);
  const out = await sitesOverview({}, ['a.com', 'b.com'], { sql, cache: undefined });
  const of = (d) => out.find((s) => s.domain === d);
  expect([of('a.com').bounceRate, of('a.com').visits, of('b.com').bounceRate, of('b.com').visits]).toEqual([75, 8, null, 0]);
});

test('the bounce rate of the period before is read too, from its own dates, and says if the difference is more than chance', async () => {
  const asked = [];
  const sql = async (q) => {
    if (!q.includes('AS bounces')) return [];
    asked.push(q);
    return [asked.length === 1 ? { sessions: '400', bounces: '280', dur: '9' } : { sessions: '400', bounces: '360', dur: '9' }];
  };
  const out = await siteStats({}, 'flisk.sh', '30d', [], { sql, cache: fakeCache() });
  expect(asked).toHaveLength(2);
  expect(asked[0]).not.toBe(asked[1]);
  expect([out.current.bounceRate, out.previous.bounceRate]).toEqual([70, 90]);
  expect(out.bounceChange).toMatchObject({ points: -20, verdict: 'lower', visits: 400, visitsBefore: 400 });
});

test('a flood of bots in the period before gives no verdict, so its end is not called a lower bounce rate', async () => {
  const calm = Array.from({ length: 12 }, (_, i) => ({ t: `2026-11-${10 + i} 00:00:00`, v: '30', vs: '33', pv: '60' }));
  const flood = [...calm, { t: '2026-11-25 00:00:00', v: '480', vs: '500', pv: '505' }];
  const ask = (before) => {
    let buckets = 0;
    const sql = async (q) => {
      if (q.includes('GROUP BY t')) return buckets++ ? before : calm;
      if (q.includes('AS bounces')) return [{ sessions: '400', bounces: '280', dur: '9' }];
      return [];
    };
    return siteStats({}, 'flisk.sh', '30d', [], { sql, cache: fakeCache() });
  };
  expect((await ask(calm)).bounceChange).toMatchObject({ verdict: 'unclear', points: 0 });
  expect((await ask(flood)).bounceChange).toBeNull();
});
