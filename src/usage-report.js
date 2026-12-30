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
const failed = new Set(); // "day site" that this copy could not send: the others go first, so that one website cannot hold them all back

// Where a click landed, without its words: the data-cta name, or the section and tag, and where the link goes. Of the link only the
// first two parts of the path: a longer one can name a person. Each place is short, so that three fit in one field.
const where = (href) => {
  const path = href.split('#')[0].split('/').filter((p) => !p.startsWith('@') && !p.startsWith('~'));
  return path.slice(0, 3).join('/') || '/';
};
const place = (e) => `${(e.cta || [e.section?.slice(0, 22), e.tag].filter(Boolean).join(' ') || 'element').slice(0, 32)}${e.href ? ` > ${where(e.href).slice(0, 25)}` : ''} x${e.clicks}`;

export function visitLine(stats) {
  const now = stats.current, change = stats.bounceChange;
  return [`days=${DAYS}`, `visitors=${now.visitors}`, `visitors-before=${stats.previous.visitors}`, `visits=${now.visits}`, `visits-before=${stats.previous.visits}`, `bounce=${now.bounceRate ?? '-'}%`,
    `before=${stats.previous.bounceRate ?? '-'}%`, `change=${change ? change.verdict : 'not-known'}`].join(' ').slice(0, MOST);
}

export function clickLines(map) {
  const list = (dead) => map.elements.filter((e) => e.dead === dead).slice(0, 3).map(place).join('; ') || 'none';
  const head = [`days=${DAYS}`, `clicks=${map.totals.clicks}`, `dead=${Math.round(map.totals.dead_share * 100)}%`,
    `depth=${map.scroll.median_depth === null ? '-' : `${Math.round(map.scroll.median_depth * 100)}%`}`].join(' | ');
  return { clicked: `${head} | top: ${list(false)}`.slice(0, MOST), dead: `dead on: ${list(true)}`.slice(0, MOST) };
}

async function send(env, site, now, stats) {
  const report = (route, why, actual) => env.TRACES.report({ route, kind: 'sampled', why, actual });
  const visits = await stats(env, site, '7d', []);
  if (visits) await report(`/usage/${site}`, 'visitor summary', visitLine(visits));
  for (const [dev, name] of DEVICES) {
    const map = await heatmap(env, site, { page: '/', dev, days: DAYS, limit: 0 }, now);
    if (!map.totals.clicks && !map.scroll.views) continue;
    const lines = clickLines(map);
    await report(`/usage/${site}/${name}`, 'home page clicks', lines.clicked);
    if (map.totals.dead) await report(`/usage/${site}/${name}/dead`, 'home page clicks on nothing', lines.dead);
  }
}

/**
 * Sends one website that has not been sent today, and says which. One for each call, so that a request never does the reads of all
 * websites at once. The row is written first, so that two requests do not send the same website, and taken back when the send fails.
 */
export async function reportUsage(env, now = Date.now(), { stats = siteStats } = {}) {
  const day = dayOf(now);
  if (!env.TRACES || finished === day) return null;
  const sent = new Set((await env.DB.prepare('SELECT site FROM usage_sent WHERE day = ?').bind(day).all()).results.map((r) => r.site));
  const left = (await fliskSites(env)).filter((s) => !isOrg(s) && !sent.has(s));
  const site = left.find((s) => !failed.has(`${day} ${s}`)) ?? left[0];
  if (!site) { finished = day; return null; }
  const claim = await env.DB.prepare('INSERT OR IGNORE INTO usage_sent (day, site) VALUES (?, ?)').bind(day, site).run();
  if (!claim.meta.changes) return null;
  await env.DB.prepare('DELETE FROM usage_sent WHERE day < ?').bind(dayOf(now - DAYS * 86400_000)).run();
  try {
    await send(env, site, now, stats);
  } catch (e) {
    await env.DB.prepare('DELETE FROM usage_sent WHERE day = ? AND site = ?').bind(day, site).run();
    failed.add(`${day} ${site}`);
    throw e;
  }
  return site;
}

/** For tests: as in a new copy of the Worker. */
export const forget = () => { finished = ''; failed.clear(); };
