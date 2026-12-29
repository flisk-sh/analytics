import { describe, expect, test } from 'bun:test';
import { bounceChange } from '../src/bounce-change.js';
import { insights } from '../src/insights.js';
import { siteStats } from '../src/stats.js';

const quiet = Array.from({ length: 10 }, (_, i) => ({ t: `2026-12-${String(i + 1).padStart(2, '0')} 00:00:00`, v: 3, vs: 3, pv: 6 }));
const overview = (visitors, series = quiet) => ({ current: { visitors }, series });

describe('insights', () => {
  test('says nothing from too few visitors', () => {
    const r = insights(overview(29), { pages: [{ k: '/', v: 29 }, { k: '/docs', v: 1 }] });
    expect(r.items).toEqual([]);
    expect(r.note).toContain('30');
  });

  test('names a one-page spike as bots', () => {
    const series = [...quiet, { t: '2026-12-11 00:00:00', v: 900, vs: 982, pv: 985 }];
    expect(insights(overview(1000, series), {}).items[0]).toContain('Dec 11 looks like bots, not people: 982 visits');
  });

  test('names every bot day and holds back advice they spoil', () => {
    const series = [...quiet, { t: '2026-12-11 00:00:00', v: 900, vs: 982, pv: 985 }, { t: '2026-12-12 00:00:00', v: 900, vs: 1021, pv: 1030 }];
    const r = insights(overview(2000, series), { pages: [{ k: '/', v: 1900 }, { k: '/a', v: 9 }], sources: [{ k: 'GitHub', v: 900 }] });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toContain('Dec 11 and Dec 12 look like bots, not people: 2,003 visits');
  });

  test('does not name a page hardly anyone opened', () => {
    const [text] = insights(overview(100), { pages: [{ k: '/', v: 90 }, { k: '/nope-xyz', v: 1 }] }).items;
    expect(text).toContain('No other page got more than 1.');
    expect(text).not.toContain('nope');
  });

  test('a busy day where people read several pages is not bots', () => {
    const series = [...quiet, { t: '2026-12-11 00:00:00', v: 200, vs: 210, pv: 600 }];
    expect(insights(overview(230, series), {}).items).toEqual([]);
  });

  test('says where people stop, who sends them and where they leave, three at most', () => {
    const r = insights(overview(191), {
      pages: [{ k: '/', v: 159 }, { k: '/fr/', v: 40 }, { k: '/docs/quickstart/', v: 11 }],
      sources: [{ k: 'Direct / None', v: 100 }, { k: 'GitHub', v: 63 }],
      links: [{ k: 'github.com/flisk-sh/flisk-cli', v: 18 }],
    });
    expect(r.items).toHaveLength(3);
    expect(r.items[0]).toContain('/docs/quickstart/, got 11');
    expect(r.items[1]).toContain('GitHub sent 63 of 191');
    expect(r.items[2]).toContain('(18 clicks)');
  });

  test('says when half the clicks on the busiest page hit nothing, naming page and device', () => {
    const say = (rows, days = 0) => insights(overview(100), { clicks: { page: '/pricing', rows, days } }).items;
    expect(say([{ dev: 'desktop', n: 100, dead: 55 }, { dev: 'mobile', n: 60, dead: 45 }])).toEqual(['On /pricing, 45 of 60 mobile clicks (75%) hit nothing clickable. Open the click heatmap and see what people expect to work.']);
    expect(say([{ dev: 'desktop', n: 40, dead: 20 }], 30)[0]).toContain('desktop clicks in the last 30 days (50%)');
    expect(say([{ dev: 'mobile', n: 29, dead: 29 }, { dev: 'desktop', n: 100, dead: 49 }])).toEqual([]);
  });

  test('reads the busiest page from D1 once, and a D1 error keeps the numbers and the other sentences', async () => {
    const sql = async (q) => {
      if (q.includes('GROUP BY k')) return q.includes('blob1 AS k') ? [{ k: '/', v: '80' }, { k: '/docs', v: '2' }] : [];
      return [{ pv: '100', visits: '95', v: '90' }];
    };
    const store = new Map();
    const cache = { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } };
    let reads = 0, down = true;
    const DB = { prepare: () => ({ bind: (site, page) => ({ all: async () => { reads++; if (down) throw new Error('D1 down'); return { results: [{ dev: 'mobile', n: 50, dead: 40 }] }; } }) }) };
    const ask = () => siteStats({ DB }, 'flisk.sh', '30d', ['insights'], { sql, cache });
    const broken = await ask();
    expect(broken.current.visitors).toBe(90);
    expect(broken.insights.items).toHaveLength(1);
    down = false; // the error was not cached
    expect((await ask()).insights.items[0]).toContain('On /, 40 of 50 mobile clicks (80%)');
    await ask();
    expect(reads).toBe(2);
  });

  test('the stats answer carries them, reading each list once', async () => {
    const asked = [];
    const sql = async (q) => {
      asked.push(q);
      if (q.includes('GROUP BY k')) return q.includes('blob1 AS k') ? [{ k: '/', v: '80' }, { k: '/docs', v: '2' }] : [];
      return [{ pv: '100', visits: '95', v: '90' }];
    };
    const out = await siteStats({}, 'flisk.sh', '30d', ['pages', 'insights'], { sql, cache: null });
    expect(out.insights.items[0]).toContain('80 visitors opened the home page');
    expect(out.panels.insights).toBeUndefined();
    expect(asked.filter((q) => q.includes('blob1 AS k'))).toHaveLength(1);
  });

  const start = (page, total) => ({ page, source: [], total });
  test('names the first page that loses more visits than the site as a whole', () => {
    const r = insights(overview(100), { start: start([{ k: '/', visits: 60, one: 45 }, { k: '/play/a', visits: 40, one: 39 }, { k: '/b', visits: 3, one: 3 }], { visits: 103, one: 87, quiet: 87 }) });
    expect(r.items[0]).toStartWith('39 of 40 visits that began on /play/a saw no other page');
  });

  test('names no first page on a site with few visits', () => {
    const r = insights(overview(30), { start: start([{ k: '/', visits: 19, one: 19 }, { k: '/b', visits: 11, one: 2 }], { visits: 30, one: 21, quiet: 21 }) });
    expect(r.items).toEqual([]);
  });

  test('says how many bounces clicked something', () => {
    const r = insights(overview(100), { start: start([{ k: '/', visits: 100, one: 90 }], { visits: 100, one: 90, quiet: 70 }) });
    expect(r.items).toEqual(['20 of the 90 visits that count as bounces also opened a link out or sent an event. See Link clicks and Events before you call them lost.']);
  });

  test('a bounce rate that moved within chance is called that, and one that moved more is named', () => {
    const say = (now, before) => insights({ ...overview(60), current: { visitors: 60, bounceRate: Math.round((now.bounces / now.sessions) * 100) }, previous: { bounceRate: Math.round((before.bounces / before.sessions) * 100) }, bounceChange: bounceChange(now, before) }, {}).items;
    expect(say({ sessions: 54, bounces: 43 }, { sessions: 60, bounces: 44 })[0]).toContain('80%, and it was 73% in the period before. With 60 visits before and 54 now that can be chance.');
    expect(say({ sessions: 400, bounces: 280 }, { sessions: 400, bounces: 360 })).toEqual(['The bounce rate went down from 90% to 70%. With 400 visits before and 400 now that is more than chance.']);
    expect(say({ sessions: 400, bounces: 360 }, { sessions: 400, bounces: 280 })[0]).toContain('went up from 70% to 90%');
    expect(say({ sessions: 29, bounces: 29 }, { sessions: 400, bounces: 100 })).toEqual([]);
  });
});
