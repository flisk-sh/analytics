// GET /api/heatmap and the click_heatmap MCP tool: one page's clicks and scroll depth as data an agent can read.
// Every click (place, page height, viewport, device, element, section, dead or not), the same clicks summed by section and
// by element, how far down people scroll, and a few plain sentences. Aggregate only: no visitor id, no IP, no time of day.
// Docs: docs/heatmap-api.md.
import { DEVS, cleanPage } from './clicks.js';
import { rowReads } from './limits.js';

const DAY_MS = 864e5;
export const SCHEMA = 'flisk.heatmap/1';
const day = (t) => new Date(t).toISOString().slice(0, 10);
const num = (v) => Number(v) || 0;
const share = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : 0);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const sec = (s) => (s ? `#${s}` : null);
const fmt = (n) => n.toLocaleString('en-US');
const clicksOf = (n) => `${fmt(n)} ${n === 1 ? 'click' : 'clicks'}`;

// The request: page (default /), dev all|mobile|desktop (default all), days 1..30 (default 30), limit raw clicks 0..2000 (default 500).
export function heatmapParams(get, now = Date.now()) {
  const page = cleanPage(get('page') || '/');
  const dev = DEVS.has(get('dev')) ? get('dev') : 'all';
  const days = Math.min(30, Math.max(1, Math.floor(Number(get('days'))) || 30));
  const raw = Number(get('limit'));
  const limit = Math.min(2000, Math.max(0, Number.isFinite(raw) && get('limit') !== null && get('limit') !== '' ? Math.floor(raw) : 500));
  return { page, dev, days, limit, since: day(now - (days - 1) * DAY_MS), until: day(now) };
}

export async function heatmap(env, site, params, now = Date.now()) {
  env.onRead?.(7); // seven queries, and nothing here is cached (src/limits.js)
  const p = params instanceof URLSearchParams ? heatmapParams((k) => params.get(k), now) : heatmapParams((k) => (params?.[k] ?? null), now);
  // Both names, not no condition: only then does the index (site, page, dev, day) leave out the days before `since`.
  const devSql = p.dev === 'all' ? " AND dev IN ('mobile', 'desktop')" : ' AND dev = ?';
  const args = [site, p.page, p.since, ...(p.dev === 'all' ? [] : [p.dev])];
  const where = `FROM clicks WHERE site = ? AND page = ? AND day >= ?${devSql}`;
  const answers = [];
  const ask = (sql, ...bound) => env.DB.prepare(sql).bind(...bound).all().then((r) => { answers.push(r); return r.results || []; });
  const q = (sql, extra = []) => ask(sql, ...args, ...extra);
  const [byDev, sections, elements, views, raw, scroll, pages] = await Promise.all([
    q(`SELECT dev, COUNT(*) AS n, SUM(kind = 'dead') AS dead, ROUND(AVG(NULLIF(ph, 0))) AS ph ${where} GROUP BY dev`),
    q(`SELECT sec, COUNT(*) AS n, SUM(kind = 'dead') AS dead, MIN(y) AS y0, MAX(y) AS y1 ${where} GROUP BY sec ORDER BY n DESC LIMIT 60`),
    q(`SELECT sec, kind, target, tag, href, cta, txt, COUNT(*) AS n, ROUND(AVG(x)) AS x, ROUND(AVG(y)) AS y ${where} GROUP BY sec, kind, target, tag, href, cta, txt ORDER BY n DESC LIMIT 100`),
    q(`SELECT dev, vw, COUNT(*) AS n ${where} AND vw > 0 GROUP BY dev, vw ORDER BY n DESC LIMIT 10`),
    p.limit ? q(`SELECT day, dev, x, y, kind, target, ph, vw, tag, sec, href, cta, txt ${where} ORDER BY day DESC, rowid DESC LIMIT ?`, [p.limit]) : [],
    q(`SELECT dev, depth, SUM(n) AS n FROM scrolls WHERE site = ? AND page = ? AND day >= ?${devSql} GROUP BY dev, depth`),
    ask('SELECT page, COUNT(*) AS n FROM clicks WHERE site = ? AND day >= ? GROUP BY page ORDER BY n DESC LIMIT 20', site, p.since),
  ]);

  const clicks = byDev.reduce((n, r) => n + num(r.n), 0);
  // Five queries go over the clicks of this page, one over those of the whole site.
  env.onRead?.(rowReads(answers, 5 * clicks + pages.reduce((n, r) => n + num(r.n), 0)));
  const dead = byDev.reduce((n, r) => n + num(r.dead), 0);
  const out = {
    schema: SCHEMA, site, page: p.page, dev: p.dev, days: p.days, since: p.since, until: p.until,
    totals: { clicks, dead, dead_share: share(dead, clicks), by_device: byDev.map((r) => ({ dev: r.dev, clicks: num(r.n), dead: num(r.dead) })) },
    layout: {
      page_height_px: Object.fromEntries(byDev.filter((r) => r.ph).map((r) => [r.dev, num(r.ph)])),
      viewports: views.map((r) => ({ dev: r.dev, width_px: num(r.vw), clicks: num(r.n) })),
    },
    sections: sections.map((r) => ({ section: sec(r.sec), clicks: num(r.n), dead: num(r.dead), dead_share: share(num(r.dead), num(r.n)), y_min_px: num(r.y0), y_max_px: num(r.y1) })),
    elements: elements.map((r) => ({
      section: sec(r.sec), kind: r.kind, dead: r.kind === 'dead', clicks: num(r.n),
      label: r.target || null, text: r.txt || null, tag: r.tag || null, href: r.href || null, cta: r.cta || null,
      x_avg: num(r.x) / 100, y_avg_px: num(r.y),
    })),
    scroll: scrollDepth(scroll),
    clicks: raw.map((r) => ({
      day: r.day, dev: r.dev, x: num(r.x) / 100, y_px: num(r.y), y_share: r.ph ? share(num(r.y), num(r.ph)) : null,
      page_height_px: num(r.ph) || null, viewport_px: num(r.vw) || null, dead: r.kind === 'dead',
      tag: r.tag || null, label: r.target || null, text: r.txt || null, href: r.href || null, cta: r.cta || null, section: sec(r.sec),
    })),
    clicks_truncated: raw.length < clicks,
    pages: pages.map((r) => ({ page: r.page, clicks: num(r.n) })),
  };
  out.dead_spots = out.elements.filter((e) => e.dead).slice(0, 20);
  out.summary = summary(out);
  return out;
}

// Page views by how far down they got. A view in bucket 40 reached at least 40% and less than 50% of the page height.
export function scrollDepth(rows) {
  const by = new Map();
  for (const r of rows) {
    const d = Math.min(100, Math.max(0, num(r.depth)));
    by.set(d, (by.get(d) || 0) + num(r.n));
  }
  const views = [...by.values()].reduce((a, b) => a + b, 0);
  const reached = [];
  for (let d = 10; d <= 100; d += 10) {
    const n = [...by].filter(([k]) => k >= d).reduce((a, [, v]) => a + v, 0);
    reached.push({ depth: d / 100, views: n, share: share(n, views) });
  }
  const half = reached.filter((r) => r.share >= 0.5).at(-1);
  const devs = [...new Set(rows.map((r) => r.dev))];
  return {
    views,
    reached,
    median_depth: views ? (half ? half.depth : 0) : null,
    by_device: devs.length > 1 ? Object.fromEntries(devs.map((dv) => [dv, scrollDepth(rows.filter((r) => r.dev === dv)).median_depth])) : undefined,
  };
}

const name = (e) => {
  const what = e.cta ? `${e.label ? `"${e.label}"` : e.tag || 'element'} (data-cta ${e.cta})` : e.label && e.kind === 'ctl' ? `"${e.label}"` : e.text ? `${e.tag || e.label} "${e.text}"` : e.tag || e.label || 'element';
  return e.section ? `${what} in ${e.section}` : what;
};

// A few short sentences, so an agent or a person can act without reading every row.
export function summary(h) {
  const t = h.totals, s = [];
  const on = `${h.page}${h.dev === 'all' ? '' : ` (${h.dev})`}`;
  if (!t.clicks && !h.scroll.views) return [`No clicks or scroll data for ${on} in the last ${h.days} days.`];
  if (t.clicks) s.push(`${clicksOf(t.clicks)} on ${on} in the last ${h.days} days. ${fmt(t.dead)} (${pct(t.dead, t.clicks)}%) hit nothing clickable.`);
  const top = h.elements.filter((e) => !e.dead).slice(0, 3);
  if (top.length) s.push(`Most clicked: ${top.map((e) => `${name(e)} (${fmt(e.clicks)})`).join(', ')}.`);
  const worst = h.sections.filter((x) => x.section && x.dead >= 3).sort((a, b) => b.dead - a.dead)[0];
  if (worst) {
    const spot = h.dead_spots.find((e) => e.section === worst.section);
    s.push(`${worst.section} has the most clicks on nothing clickable: ${fmt(worst.dead)} of ${fmt(worst.clicks)}${spot ? `, mostly on ${name({ ...spot, section: null })}` : ''}. Make that clickable or make it look less like a link.`);
  }
  const busiest = h.sections.find((x) => x.section);
  if (busiest) s.push(`Busiest section: ${busiest.section} with ${clicksOf(busiest.clicks)}.`);
  const sc = h.scroll;
  if (sc.views) {
    const bottom = sc.reached.at(-1).share, mid = sc.reached[4].share;
    s.push(`${fmt(sc.views)} page views measured for scroll: ${Math.round(mid * 100)}% get halfway down, ${Math.round(bottom * 100)}% reach the bottom.`);
  }
  const old = h.sections.find((x) => !x.section);
  if (old && old.clicks) s.push(`${clicksOf(old.clicks)} ${old.clicks === 1 ? 'has' : 'have'} no section: an older a.js, or a click outside any element with an id.`);
  return s;
}
