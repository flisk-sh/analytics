// GET /api/endowment?site=&event=owned&days=30: how many daily visitors a site had, and how many of them sent one custom event.
// `gel endowment` reads it to judge whether people get something of their own on first use (the endowed share).
// Counts only. Visitors get no cookie (docs/adr/0002): a visitor is a hash that changes every day, so it cannot follow a person across
// days and has no "kept" number. The product counts what people kept from its own store.
// Nothing new is stored: it reads the data points a.js already writes (blob14 = '' for a pageview, 'event' with the name in blob15).
import { DATASET, cached, runSql, validDomain } from './stats.js';

const DAY_MS = 864e5;
// The same name rule as cleanEvent in events.js. Here a bad name is refused, never cleaned.
const NAME = /^[a-z0-9._-]{1,40}$/;
const num = (v) => Math.max(0, Math.floor(Number(v)) || 0);

// The request: event (default owned), days 1..30 (default 30, like /api/heatmap). Returns null for a bad event name.
export function endowmentParams(get) {
  const raw = get('event');
  const event = raw === null || raw === undefined ? 'owned' : String(raw);
  if (!NAME.test(event)) return null;
  const days = Math.min(30, Math.max(1, Math.floor(Number(get('days'))) || 30));
  return { event, days };
}

// Query rows ({ kind: '' | 'event', v }) to the answer. A visitor hash includes the day, so a distinct count over the
// whole window is the daily visitors added up (the same count as the sites list and the site view).
// An event can come from a visitor whose pageview was not counted (Do Not Track drops the pageview, not the event call
// from code). Endowed never exceeds visitors, so the answer is always a share of the visitors.
export function endowmentAnswer(rows, { site, event, days }, now = Date.now()) {
  const by = (kind) => num((rows || []).find((r) => String(r.kind ?? '') === kind)?.v);
  const visitors = by('');
  return { site, event, since: new Date(now - days * DAY_MS).toISOString().slice(0, 10), days, visitors, endowed: Math.min(by('event'), visitors) };
}

// One Analytics Engine query, cached for 10 minutes like the 30 day stats. `event` and `site` are checked before this runs.
export async function endowment(env, site, p, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, now = Date.now() } = {}) {
  if (!validDomain(site) || !NAME.test(p.event)) throw new Error('bad site or event name');
  const q = `SELECT blob14 AS kind, COUNT(DISTINCT blob8) AS v FROM ${DATASET} WHERE index1 = '${site}' AND (blob14 = '' OR (blob14 = 'event' AND blob15 = '${p.event}')) AND timestamp > NOW() - INTERVAL '${p.days}' DAY GROUP BY kind`;
  const rows = await cached(cache, `${site}/endowment/${p.event}/${p.days}`, 600, () => sql(q));
  return endowmentAnswer(rows, { site, ...p }, now);
}
