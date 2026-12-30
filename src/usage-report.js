// What visitors did on each Flisk website, sent once a day to Flisk Traces (docs/adr/0035), so that whoever improves a page can read it
// there without an Analytics sign-in. Flisk's own sites only, and numbers and place names only: never the words of a control or of a page.
import { heatmap } from './heatmap.js';
import { fliskSites } from './sites.js';
import { isOrg } from './org.js';
import { siteStats } from './stats.js';

const DAYS = 7;
const DEVICES = [['mobile', 'phone'], ['desktop', 'desktop']];
const MOST = 200; // what Traces keeps of one field
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

let finished = ''; // the day on which this copy of the Worker found nothing left to send

// Where a click landed, without its words: the data-cta name, or the section and tag, and the link's target.
const place = (e) => `${e.cta || [e.section, e.tag].filter(Boolean).join(' ') || 'element'}${e.href ? ` > ${e.href}` : ''} x${e.clicks}`;

export function visitLine(stats) {
  const now = stats.current, change = stats.bounceChange;
  return [`days=${DAYS}`, `visitors=${now.visitors}`, `visits=${now.visits}`, `bounce=${now.bounceRate ?? '-'}%`,
    `before=${stats.previous.bounceRate ?? '-'}%`, `change=${change ? change.verdict : 'not-known'}`].join(' ').slice(0, MOST);
}

export function clickLine(map) {
  const top = (dead) => map.elements.filter((e) => e.dead === dead).slice(0, dead ? 2 : 3).map(place).join('; ') || 'none';
  return [`days=${DAYS}`, `clicks=${map.totals.clicks}`, `dead=${Math.round(map.totals.dead_share * 100)}%`,
    `depth=${map.scroll.median_depth === null ? '-' : `${Math.round(map.scroll.median_depth * 100)}%`}`,
    `top: ${top(false)}`, `dead on: ${top(true)}`].join(' | ').slice(0, MOST);
}

async function send(env, site, now, stats) {
  const report = (route, why, actual) => env.TRACES.report({ route, kind: 'sampled', why, actual });
  const visits = await stats(env, site, '7d', []);
  if (visits) await report(`/usage/${site}`, 'visitor summary', visitLine(visits));
  for (const [dev, name] of DEVICES) {
    const map = await heatmap(env, site, { page: '/', dev, days: DAYS, limit: 0 }, now);
    if (map.totals.clicks || map.scroll.views) await report(`/usage/${site}/${name}`, 'home page clicks', clickLine(map));
  }
}

/**
 * Sends one website that has not been sent today, and says which. One for each call, so that a request never does the reads of all
 * websites at once. The row is written first: a website that cannot be read is tried again tomorrow, not on every request.
 */
export async function reportUsage(env, now = Date.now(), { stats = siteStats } = {}) {
  const day = dayOf(now);
  if (!env.TRACES || finished === day) return null;
  const sent = new Set((await env.DB.prepare('SELECT site FROM usage_sent WHERE day = ?').bind(day).all()).results.map((r) => r.site));
  const site = (await fliskSites(env)).filter((s) => !isOrg(s)).find((s) => !sent.has(s));
  if (!site) { finished = day; return null; }
  const claim = await env.DB.prepare('INSERT OR IGNORE INTO usage_sent (day, site) VALUES (?, ?)').bind(day, site).run();
  if (!claim.meta.changes) return null;
  await send(env, site, now, stats);
  return site;
}

/** For tests: as in a new copy of the Worker. */
export const forget = () => { finished = ''; };
