// Who used the sites a lot, and what one of them did (docs/adr/0009). Visits are put together by network, place and kind of browser, as
// for the totals (docs/adr/0008): probably one person, never a name. Only Flisk's own people see this (onList in auth.js).
import { signalsOf } from './journeys.js';
import { isOrg } from './org.js';
import { isKnown } from './source.js';
import { DATASET, cached, runSql, validDomain } from './stats.js';

export const KEY = { net: 'blob19', country: 'blob4', city: 'blob12', browser: 'blob5', os: 'blob6', device: 'blob7' };
export const DAYS = 30;
export const ROWS = 2000; // the newest rows read for the details
export const TOP = 15; // groups looked at for the list, busiest first
export const MIN_ACTIONS = 5;
// Sites in one query. Analytics Engine refuses a query over 10,000 characters, and everybody's sites together can be longer than that.
export const SITES_PER_QUERY = 20;
// Time counts between two actions at most this far apart. The tracker sees no reading, so a longer gap may be an empty chair.
export const GAP = 10 * 60_000;
export const LEAD_MINUTES = 10;
const BUYING = /pric|plan|install|sign_?up|signup|copied|download|checkout|contact|demo/i;

const ms = (t) => Date.parse(`${String(t).slice(0, 19).replace(' ', 'T')}Z`);
const keyOf = (r) => Object.keys(KEY).map((k) => String(r[k] || '')).join('|');
// A value inside a quoted LIKE. Every sign that is not plain text becomes "any one character", so nothing can end the quote.
export const like = (v) => `'${String(v).slice(0, 100).replace(/[^\p{L}\p{N}\p{M} .,()-]/gu, '_')}'`;
const same = (who) => Object.keys(KEY).filter((k) => who[k] !== undefined).map((k) => `${KEY[k]} LIKE ${like(who[k])}`).join(' AND ');

/** Why this could be a customer: said in words, so a person can judge it. */
export function leadSigns({ minutes, days, steps }) {
  const out = [];
  if (minutes >= LEAD_MINUTES) out.push(`Active for ${minutes} minutes`);
  if (days >= 2) out.push(`Came back on ${days} days`);
  const want = [...new Set(steps.filter((s) => BUYING.test(s.kind === 'pageview' ? s.path : s.target)).map((s) => (s.kind === 'pageview' ? s.path : s.target)))];
  if (want.length) out.push(`Looked at ${want.slice(0, 4).join(', ')}`);
  return out;
}

// rows: the raw records, in any order. Newest group first; the page sorts the list by use.
export function groupVisitors(rows) {
  const by = new Map();
  for (const r of rows) (by.get(keyOf(r)) || by.set(keyOf(r), []).get(keyOf(r))).push(r);
  return [...by.values()].map((list) => {
    list.sort((a, b) => ms(a.t) - ms(b.t));
    const steps = list.map((r) => ({ t: new Date(ms(r.t)).toISOString().slice(0, 19) + 'Z', site: String(r.site || ''), kind: r.kind === 'click' || r.kind === 'event' ? r.kind : 'pageview', path: String(r.path || ''), target: String(r.target || '') }));
    let active = 0;
    steps.forEach((s, i) => { const d = i ? ms(s.t) - ms(steps[i - 1].t) : 0; if (d <= GAP) active += d; });
    // The visitor code differs per person, site and day, so two codes on one site on one day are two people.
    const codes = new Map();
    for (const r of list) { const k = `${r.site}|${String(r.t).slice(0, 10)}`; (codes.get(k) || codes.set(k, new Set()).get(k)).add(r.visitor); }
    const sites = [...new Set(steps.map((s) => s.site))];
    const v = { who: Object.fromEntries(Object.keys(KEY).map((k) => [k, String(list[0][k] || '')])), first: steps[0].t, last: steps.at(-1).t, minutes: Math.round(active / 60_000), days: new Set(steps.map((s) => s.t.slice(0, 10))).size, people: Math.max(...[...codes.values()].map((c) => c.size)), sites,
      source: String(list.find((r) => isKnown(r.source))?.source || ''), actions: steps.length,
      // A weak sign alone (many pages, one look at the FAQ) is an interested person, not trouble.
      trouble: sites.flatMap((site) => signalsOf(steps.filter((s) => s.site === site)).filter((s) => s.strong).map(({ code, detail }) => ({ code, detail: `${site}: ${detail}` }))), steps };
    return { ...v, lead: v.people === 1 ? leadSigns(v) : [] };
  }).sort((a, b) => ms(b.last) - ms(a.last));
}

/** `who`: some of KEY. With none, the visitors who did the most; with some, everybody who fits. */
export async function activeVisitors(env, domains, who = {}, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default } = {}) {
  const list = domains.filter((d) => validDomain(d) && !isOrg(d)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const picked = Object.fromEntries(Object.keys(KEY).filter((k) => who[k]).map((k) => [k, String(who[k])]));
  const all = !Object.keys(picked).length;
  if (!list.length) return { days: DAYS, truncated: false, visitors: [] };
  return cached(cache, `visitors/${encodeURIComponent(JSON.stringify(picked))}/${list.join(',')}`, all ? 600 : 60, async () => {
    const parts = [];
    for (let i = 0; i < list.length; i += SITES_PER_QUERY) parts.push(list.slice(i, i + SITES_PER_QUERY));
    // The same question to each part of the sites.
    const ask = async (query) => (await Promise.all(parts.map((part) => sql(query(`FROM ${DATASET} WHERE index1 IN (${part.map((d) => `'${d}'`).join(', ')}) AND timestamp > NOW() - INTERVAL '${DAYS}' DAY`))))).flat();
    const cols = Object.entries(KEY).map(([k, c]) => `${c} AS ${k}`).join(', ');
    let where = same(picked);
    if (all) {
      const counted = new Map();
      for (const r of await ask((from) => `SELECT ${cols}, COUNT() AS n ${from} AND blob12 != '' GROUP BY ${Object.keys(KEY).join(', ')} ORDER BY n DESC LIMIT ${parts.length > 1 ? ROWS : TOP}`)) {
        const k = keyOf(r);
        counted.set(k, { ...r, n: Number(r.n) + (counted.get(k)?.n ?? 0) });
      }
      const top = [...counted.values()].sort((a, b) => b.n - a.n).slice(0, TOP).filter((r) => r.n >= MIN_ACTIONS);
      if (!top.length) return { days: DAYS, truncated: false, visitors: [] };
      where = `(${top.map((r) => `(${same(Object.fromEntries(Object.keys(KEY).map((k) => [k, r[k] || ''])))})`).join(' OR ')})`;
    }
    const rows = (await ask((from) => `SELECT index1 AS site, timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob2 AS source, blob8 AS visitor, ${cols} ${from} AND ${where} ORDER BY t DESC LIMIT ${ROWS}`))
      .sort((a, b) => ms(b.t) - ms(a.t)).slice(0, ROWS);
    const visitors = groupVisitors(rows);
    if (all) visitors.sort((a, b) => b.lead.length - a.lead.length || b.minutes - a.minutes || b.actions - a.actions);
    return { days: DAYS, truncated: rows.length >= ROWS, visitors };
  });
}
