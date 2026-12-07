import { describe, expect, test } from 'bun:test';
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

  test('the stats answer carries them, reading each list once', async () => {
    const asked = [];
    const sql = async (q) => {
      asked.push(q);
      if (q.includes('GROUP BY k')) return q.includes('blob1 AS k') ? [{ k: '/', v: '80' }, { k: '/docs', v: '2' }] : [];
      return [{ uv: '90', pv: '100', visits: '95', v: '1' }];
    };
    const out = await siteStats({}, 'flisk.sh', '30d', ['pages', 'insights'], { sql, cache: null });
    expect(out.insights.items[0]).toContain('80 daily visitors opened the home page');
    expect(out.panels.insights).toBeUndefined();
    expect(asked.filter((q) => q.includes('blob1 AS k'))).toHaveLength(1);
  });
});
