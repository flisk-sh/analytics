// Reads the dashboard numbers from Analytics Engine through its SQL API.
// Free plan: 10,000 SQL reads a day, so every answer is cached (Cache API, free) and one page load asks for everything at once.

import { isTeam, teamCopy } from './teams.js';
import { crawlerCount, crawlerSql, findCrawlers, MOST_SQL, notCrawlers } from './crawlers.js';
import { bounceChange } from './bounce-change.js';
import { deadByDevice } from './clicks.js';
import { botsSpoil, insights } from './insights.js';
import { issuesOf } from './issues.js';
import { stuckJourneys } from './journeys.js';
import { countryFlag, flagOf, languagesToAdd, nameOf, suggestLanguages } from './languages.js';
import { isOrg, siteName } from './org.js';
import { NO_SOURCE, SAME_SITE, shown, sourceOf, UNKNOWN } from './source.js';

export const DATASET = 'flisk_analytics';
// The daily hash (blob8, see visitorHash in ingest.js) tells visitors apart within one day. It changes every day, so on its own it
// counts someone who comes back tomorrow again.
const VISITOR = 'blob8';
// Visitors over several days, with a person who comes back counted once (docs/adr/0008). No visit is tied to a person: visits are
// put in groups of the same network, place and kind of browser, and a group counts as many visitors as it had on an average day
// that it was seen. One person on three days is 1; fifty customers of one provider every day are 50.
// A visit stored without a network name (before December 23, 2026) says too little, so it is a group of its own.
// The browser's language is not in the group: one visitor can send two, and would then count twice.
const GROUP = ['blob4', 'blob12', 'blob5', 'blob6', 'blob7', `IF(blob19 = '', ${VISITOR}, blob19)`];
/** One query: per site, the groups first seen at least a week before `end` as `n`, and those of them seen again a week or more later as `back` (docs/adr/0027). */
export const comebackSql = (from, end, tail = '') => `SELECT site, COUNT() AS n, SUM(IF(t1 - t0 >= 604800, 1, 0)) AS back FROM (SELECT index1 AS site, ${GROUP.map((c, i) => `${c} AS g${i}`).join(', ')}, toUnixTimestamp(MIN(timestamp)) AS t0, toUnixTimestamp(MAX(timestamp)) AS t1 ${from} GROUP BY site, ${GROUP.map((_, i) => `g${i}`).join(', ')}) WHERE t0 <= ${end / 1000 - 604800} GROUP BY site${tail}`;
/** One query: visitors as `v`, per `by` ({ name: column }) when given. `from` is the FROM and WHERE part. */
export function visitorsSql(from, by = {}, tail = '') {
  const names = Object.keys(by), g = GROUP.map((_, i) => `g${i}`);
  const cols = [...names.map((n) => `${by[n]} AS ${n}`), ...GROUP.map((c, i) => `${c} AS g${i}`)];
  // Analytics Engine takes one subquery, not two, so this is the average day and not the busiest.
  return `SELECT ${[...names, 'SUM(n) AS v'].join(', ')} FROM (SELECT ${cols.join(', ')}, CEIL(COUNT(DISTINCT ${VISITOR}) / COUNT(DISTINCT toStartOfInterval(timestamp, INTERVAL '1' DAY))) AS n ${from} GROUP BY ${[...names, ...g].join(', ')})${names.length ? ` GROUP BY ${names.join(', ')}` : ''}${tail}`;
}
// The longest a visit counts for in the average visit duration, in seconds.
export const VISIT_CAP = 1800;
export const RANGES = { today: { n: 1, step: 'HOUR', ttl: 60 }, '7d': { n: 7, step: 'DAY', ttl: 300 }, '30d': { n: 30, step: 'DAY', ttl: 600 }, '12m': { n: 365, step: 'WEEK', ttl: 3600 } };
export const PANELS = {
  channels: 'blob3', sources: 'blob2', campaigns: 'blob10', themes: 'blob13', pages: 'blob1',
  countries: 'blob4', regions: 'blob11', cities: 'blob12',
  browsers: 'blob5', os: 'blob6', devices: 'blob7', links: 'blob15', visitorlangs: 'blob16',
  events: 'blob15',
  networks: 'blob19', referrers: 'blob20',
};
// Link clicks and custom events are their own data points (blob14 = 'click' or 'event'); everything else counts pageviews only (blob14 = '').
const KIND = { links: 'click', events: 'event' };
// `languages` has no column of its own: it is worked out from the countries and the pages.
// `insights` is worked out from the overview and the pages, sources and links lists.
// `landings` (the first page of a visit) and `arrivals` (the source of that page) come from one read, see entries().
const ENTRY = { landings: 'page', arrivals: 'source' };
export const DERIVED = ['languages', 'insights', ...Object.keys(ENTRY)];
export const DEFAULT_PANELS = ['channels', 'pages', 'countries', 'browsers'];
const SITE_RE = /^[a-z0-9]([a-z0-9.-]{0,98}[a-z0-9])?$/;
export const validDomain = (d) => SITE_RE.test(String(d || '')) && d.includes('.');

// Visits an owner made to their own sites before the beacon learned to drop them (isOwnVisit in ingest.js) are still in
// Analytics Engine, which cannot delete. A row in the D1 table hidden_visits (owner, country, city, os, before ms) leaves
// out every pageview, click and event on that owner's sites from that place and system before that time. The rows are
// read at most once a minute per isolate. Only the D1 row holds the place; the code never does.
let hiddenAt = 0;
let hiddenRules = [];
export function resetHiddenCache() { hiddenAt = 0; hiddenRules = []; }
const lit = (v) => `'${String(v).replace(/[^\p{L}\p{N} .,'()-]/gu, '').replace(/'/g, "''")}'`;
// Every rule, or with `sql` only the rules for the sites that this query names: one person's rules never make another's query longer.
export async function hiddenFilter(env, now = Date.now(), sql = null) {
  if (!hiddenAt || now - hiddenAt >= 60_000) {
    try {
      const { results: rules = [] } = await env.DB.prepare('SELECT owner, country, city, os, before FROM hidden_visits').all();
      const { results: sites = [] } = rules.length ? await env.DB.prepare('SELECT domain, owner FROM sites').all() : { results: [] };
      const teams = sites.some((x) => isTeam(x.owner)) ? await teamCopy(env, now) : null;
      hiddenRules = rules.map((r) => {
        const own = sites.filter((x) => x.owner === r.owner || teams?.get(x.owner)?.members.has(r.owner)).map((x) => lit(x.domain));
        return { owner: r.owner, own, cond: `blob4 = ${lit(r.country)} AND blob12 = ${lit(r.city)} AND blob6 = ${lit(r.os)} AND timestamp < toDateTime('${new Date(Number(r.before)).toISOString().slice(0, 19).replace('T', ' ')}')` };
      }).filter((r) => r.own.length);
      hiddenAt = now;
    } catch { /* no table yet: hide nothing */ }
  }
  // Each owner's sites are written once, and only those the query names: Analytics Engine refuses a query over 10,000 characters.
  const byOwner = new Map();
  for (const r of hiddenRules) {
    const own = sql === null ? r.own : r.own.filter((d) => sql.includes(d));
    // Members of one team have the same sites, so their rules share one list.
    const key = own.join();
    if (own.length) (byOwner.get(key) ?? byOwner.set(key, { own, conds: [] }).get(key)).conds.push(r.cond);
  }
  return [...byOwner.values()].map(({ own, conds }) => `NOT (index1 IN (${own.join(', ')}) AND ${conds.length > 1 ? `(${conds.map((c) => `(${c})`).join(' OR ')})` : conds[0]})`).join(' AND ');
}
export const withHidden = (sql, cond) => (cond ? sql.replaceAll(`FROM ${DATASET} WHERE `, `FROM ${DATASET} WHERE ${cond} AND `) : sql);

// Sources that bots forge as their referrer. Visits that carry one are left out of every chart, list and log, past ones too.
// The records stay, so removing a name brings them back. aocr.org: one Chrome version on many home connections, one page each.
export const FAKE_SOURCES = ['aocr.org'];
const NOT_FAKE = `NOT (blob2 IN (${FAKE_SOURCES.map(lit).join(', ')}))`;

// Networks that scrapers rent addresses from, so that a script looks like a person at home (docs/adr/0007). The names are
// parts of what Cloudflare calls the network, in lower case.
// RCN is an internet provider with customers at home on its own AS6079; its name on the numbers of other carriers is not.
// AS203020 is HostRoyale, which rents servers and VPN exits, so it goes by number: its name there can read "Private Customer" (docs/adr/0036).
// People use some of these too, so a name is not enough: only a desktop Linux browser that came from nowhere is left out.
// The records stay, so removing a name brings its visits back.
export const PROXY_NETWORKS = ['%code200%', '%bright data%', '%egihosting%', '%cloudfanatic%', '%core ip solutions%', '%aviationai%', '%aviation re %', '%subnet digital%', '%wookra%', '%ace data centers%', 'as3257 rcn', 'as4637 rcn', 'as203020 %'];
// A second page of such a visit is "Same site" (docs/adr/0019), so both are left out. That also drops the later pages of a person
// on one of these networks who did follow a link: one query cannot look at the page before, and the first page still counts.
const NOWHERE = `blob2 IN (${[NO_SOURCE.source, SAME_SITE.source].map((s) => `'${s}'`).join(', ')})`;
const PROXY_NAMES = new RegExp(`^(?:${PROXY_NETWORKS.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('%', '.*')).join('|')})$`);
/** Says the same as the first and last part of NOT_PROXY, for what is stored without a network and cannot be left out when read. */
export const isProxyBrowser = ({ os, device, network }) => os === 'Linux' && device === 'Desktop' && PROXY_NAMES.test(String(network).toLowerCase());
export const NOT_PROXY = `NOT (blob6 = 'Linux' AND blob7 = 'Desktop' AND ${NOWHERE} AND (${PROXY_NETWORKS.map((n) => `lower(blob19) LIKE '${n}'`).join(' OR ')}))`;

// Bot floods from before network names were stored: a site, and the hours of the flood (UTC). Only desktop visits that came
// from nowhere are left out, so a person who followed a link or used a phone in those hours still counts.
// tools.flisk.si: about 2,570 visitors from over 50 countries in nine hours, then about 1,020 from China, nearly all on the home page.
export const FLOODS = [
  { site: 'tools.flisk.si', from: '2026-12-02 00:00:00', to: '2026-12-02 09:00:00' },
  { site: 'tools.flisk.si', from: '2026-12-03 23:00:00', to: '2026-12-04 11:00:00' },
  // Chrome on Linux only, one page each, from home connections in no pattern a network name could catch: 279 of tools' 292 visits
  // in four days, and on videos the page /watch without a video, which no link opens (docs/adr/0022).
  { site: 'tools.flisk.si', from: '2026-12-21 13:00:00', to: '2026-12-25 00:00:00', os: 'Linux' },
  { site: 'videos.flisk.si', from: '2026-12-23 11:00:00', to: '2026-12-24 14:00:00', os: 'Linux' },
];
// Only for the sites that this query names, so the others' queries do not get longer.
export const notFlood = (sql) => FLOODS.filter((f) => sql.includes(`'${f.site}'`)).map((f) => ` AND NOT (index1 = ${lit(f.site)} AND ${NOWHERE} AND blob7 = 'Desktop'${f.os ? ` AND blob6 = ${lit(f.os)}` : ''} AND timestamp >= toDateTime('${f.from}') AND timestamp < toDateTime('${f.to}'))`).join('');

export async function runSql(env, sql, fetchImpl = fetch) {
  const post = async (q) => {
    const res = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.CF_API_TOKEN}`, 'content-type': 'text/plain' },
      body: q,
    });
    // Keep the first part of the answer: Analytics Engine says what is wrong with a query there.
    if (!res.ok) throw new Error(`sql ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
    return (await res.json()).data || [];
  };
  const listed = `${NOT_FAKE} AND ${NOT_PROXY}`;
  const crawlers = sql.includes(`FROM ${DATASET} WHERE `) ? await findCrawlers(crawlerSql(DATASET, listed), post) : [];
  const hidden = await hiddenFilter(env, Date.now(), sql);
  const all = (skip) => withHidden(withHidden(sql, `${listed}${notFlood(sql)}${skip}`), hidden);
  // The crawlers get the room that the query leaves, shared by each part of it that reads the dataset.
  const parts = sql.split(`FROM ${DATASET} WHERE `).length - 1;
  // The owner's rule goes on last, so it reads first after WHERE.
  sql = all(parts ? notCrawlers(crawlers, NOWHERE, Math.floor((MOST_SQL - all('').length) / parts)) : '');
  env.onRead?.(); // one of the day's SQL reads (src/limits.js)
  return post(sql);
}

// A window is a preset ({ n } days back from now) or a custom { from, to } in epoch ms, already rounded to whole hours.
const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const win = (w, prev) => {
  if (w.from != null) {
    const span = w.to - w.from;
    return prev ? `timestamp >= toDateTime('${sqlTime(w.from - span)}') AND timestamp < toDateTime('${sqlTime(w.from)}')` : `timestamp >= toDateTime('${sqlTime(w.from)}') AND timestamp < toDateTime('${sqlTime(w.to)}')`;
  }
  return prev ? `timestamp > NOW() - INTERVAL '${w.n * 2}' DAY AND timestamp <= NOW() - INTERVAL '${w.n}' DAY` : `timestamp > NOW() - INTERVAL '${w.n}' DAY`;
};
const base = (site, w, kind = '') => `FROM ${DATASET} WHERE index1 = '${site}' AND blob14 = '${kind}' AND ${w}`;
const num = (v) => Number(v) || 0;

const stepMs = { HOUR: 3600e3, DAY: 86400e3, WEEK: 7 * 86400e3 };
const bucketStart = (ms, step) => {
  // toStartOfInterval starts weeks on Monday, unlike the Unix epoch (Thursday).
  const origin = step === 'WEEK' ? Date.UTC(1970, 0, 5) : 0;
  return origin + Math.floor((ms - origin) / stepMs[step]) * stepMs[step];
};
const bucketKey = (ms, step) => sqlTime(bucketStart(ms, step));

const STEPS = { hour: 'HOUR', day: 'DAY', week: 'WEEK' };
const MAX_BUCKETS = 800;

// Turn the request (a preset, or a custom from/to, and an optional interval) into one plain window.
// Custom windows are rounded out to whole hours so the cache key is stable and the buckets line up.
export function resolveWindow({ range = '30d', from, to, by } = {}, now = Date.now()) {
  let w;
  if (from != null && to != null && from !== '' && to !== '') {
    let f = Math.floor(Number(from) / 3600e3) * 3600e3, t = Math.ceil(Number(to) / 3600e3) * 3600e3;
    if (!Number.isFinite(f) || !Number.isFinite(t) || t <= f || t - f > 400 * 86400e3 || t > now + 3600e3) return null;
    const span = t - f;
    w = { from: f, to: t, count: 0, step: span <= 8 * 86400e3 ? 'HOUR' : span <= 120 * 86400e3 ? 'DAY' : 'WEEK', ttl: 300, key: `c${f / 1000}-${t / 1000}` };
  } else {
    const r = RANGES[range];
    if (!r) return null;
    w = { n: r.n, step: r.step, ttl: r.ttl, key: range };
  }
  const span = w.from != null ? w.to - w.from : w.n * 86400e3;
  let step = STEPS[String(by || '').toLowerCase()] || w.step;
  while (span / stepMs[step] > MAX_BUCKETS && step !== 'WEEK') step = step === 'HOUR' ? 'DAY' : 'WEEK';
  w.step = step;
  w.end = w.from != null ? w.to - 1 : now;
  w.count = step === 'WEEK'
    ? 1 + (bucketStart(w.end, step) - bucketStart(w.from ?? now - span, step)) / stepMs.WEEK
    : Math.max(1, Math.round(span / stepMs[step]));
  w.key += `/${step}`;
  return w;
}

// Visitors, visits and pageviews per bucket, with empty buckets filled with 0 so the chart has no holes.
export function fillBuckets(rows, step, count, now = Date.now()) {
  const have = new Map(rows.map((r) => [String(r.t).slice(0, 19), { v: num(r.v), pv: num(r.pv ?? r.v), vs: num(r.vs ?? r.v) }]));
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const key = bucketKey(now - i * stepMs[step], step);
    out.push({ t: key, ...(have.get(key) || { v: 0, pv: 0, vs: 0 }) });
  }
  return out;
}
// Daily rows added up into weeks that start on Monday, as toStartOfInterval would. So a bar of the chart counts
// a person once a day, and the tiles count them once.
export function weeksOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const t = Date.parse(`${String(r.t).slice(0, 19).replace(' ', 'T')}Z`);
    if (!Number.isFinite(t)) continue;
    const k = bucketKey(t, 'WEEK'), e = by.get(k) || { t: k, v: 0, pv: 0, vs: 0 };
    e.v += num(r.v); e.pv += num(r.pv ?? r.v); e.vs += num(r.vs ?? r.v);
    by.set(k, e);
  }
  return [...by.values()];
}
export function fillSeries(rows, range, now = Date.now()) {
  const { step, count, end } = resolveWindow({ range }, now);
  return fillBuckets(rows, step, count, end);
}

async function overview(env, site, w, sql) {
  const { step } = w;
  const bucketsIn = (w_) => sql(`SELECT toStartOfInterval(timestamp, INTERVAL '1' ${step === 'WEEK' ? 'DAY' : step}) AS t, COUNT(DISTINCT ${VISITOR}) AS v, SUM(_sample_interval) AS pv, COUNT(DISTINCT blob9) AS vs ${base(site, w_)} GROUP BY t ORDER BY t`);
  const visitsIn = (w_) => sql(`SELECT COUNT() AS sessions, SUM(IF(pv = 1, 1, 0)) AS bounces, AVG(IF(dur > ${VISIT_CAP}, ${VISIT_CAP}, dur)) AS dur FROM (SELECT blob9 AS sid, SUM(_sample_interval) AS pv, toUnixTimestamp(MAX(timestamp)) - toUnixTimestamp(MIN(timestamp)) AS dur ${base(site, w_)} AND blob9 != '' GROUP BY sid)`).catch(() => null);
  const [cur, prev, people, peopleBefore, series, sess, sessBefore, seriesBefore] = await Promise.all([
    sql(`SELECT SUM(_sample_interval) AS pv, COUNT(DISTINCT blob9) AS visits ${base(site, win(w))}`),
    sql(`SELECT SUM(_sample_interval) AS pv, COUNT(DISTINCT blob9) AS visits ${base(site, win(w, true))}`),
    sql(visitorsSql(base(site, win(w)))),
    sql(visitorsSql(base(site, win(w, true)))),
    // Analytics Engine has no WEEK unit ("unsupported time unit: WEEK"): weeks are days added up, below.
    bucketsIn(win(w)),
    // Bounce and duration need a subquery. If Analytics Engine refuses it these two show a dash instead of failing the page.
    // A visit is one session id (sessionStorage, so one tab). The empty id is every browser that keeps no sessionStorage,
    // not one visit, so it is left out. A tab left open for days is not a days-long visit: each one counts at most
    // VISIT_CAP seconds (Analytics Engine has no window functions to split a tab at 30 idle minutes).
    visitsIn(win(w)),
    visitsIn(win(w, true)),
    // Only to see if bots filled the period before: a flood that ended is not a lower bounce rate.
    bucketsIn(win(w, true)).catch(() => null),
  ]);
  const a = cur[0] || {}, p = prev[0] || {};
  const metrics = (x, v, s) => {
    const pv = num(x.pv), visits = num(x.visits);
    // No visits or no sessions is no data: null, never 0, so the page shows a dash and deltas stay honest.
    const sessions = s ? num(s.sessions) : 0;
    return { visitors: num(v[0]?.v), visits, pageviews: pv, viewsPerVisit: visits ? +(pv / visits).toFixed(2) : null,
      bounceRate: sessions ? Math.round((num(s.bounces) / sessions) * 100) : null, duration: sessions ? Math.round(num(s.dur)) : null };
  };
  const asNumbers = (rows) => rows.map((r) => ({ vs: num(r.vs), pv: num(r.pv) }));
  // Not known is not clean: without the earlier buckets there is no verdict.
  const fair = seriesBefore && !botsSpoil(asNumbers(series)) && !botsSpoil(asNumbers(seriesBefore));
  const counts = (r) => ({ sessions: num(r?.[0]?.sessions), bounces: num(r?.[0]?.bounces) });
  return { current: metrics(a, people, sess?.[0]), previous: metrics(p, peopleBefore, sessBefore?.[0]), bounceChange: fair ? bounceChange(counts(sess), counts(sessBefore)) : null, step: step.toLowerCase(), from: w.from ?? null, to: w.to ?? null, series: fillBuckets(step === 'WEEK' ? weeksOf(series) : series, step, w.count, w.end) };
}

async function languages(site, w, sql) {
  const top = (col, limit) => sql(visitorsSql(`${base(site, win(w))} AND ${col} != ''`, { k: col }, ` ORDER BY v DESC LIMIT ${limit}`)).then((r) => r.map((x) => ({ k: String(x.k), v: num(x.v) })));
  const [countries, pages] = await Promise.all([top('blob4', 100), top('blob1', 300)]);
  return suggestLanguages(countries, pages);
}

// Share of all visitors in the window, as a whole percent. A visitor with no language sent is in the total but in no row.
const withShare = (list, total) => list.map((x) => ({ ...x, n: total ? `${Math.round((x.v / total) * 100)}%` : '' }));

// How visits begin and whether they go on (docs/adr/0022). A visit is one tab id. `one`: it had one page view, which is what
// the bounce rate counts. `quiet`: one page view, and no link out and no event either. Someone who opens a listed site
// from a list has done what the list is for, so `one` alone would call that visit a failure.
// One read for the pages, the sources and the totals. The rows are the pairs of both, so the limit is far above what a site has.
export const ENTRY_ROWS = 2000;
// A click or an event carries no source, and can be stored in the same second as the page view: it never counts as the first page.
// Time is stored in whole seconds. An app that changes its route at once stores two pages in one, and "Same site" is never the first of them.
export const FIRST = `IF(blob14 = '', toUnixTimestamp(timestamp) + IF(blob2 = '${SAME_SITE.source}', 1, 0), 4294967295)`;
async function entries(site, w, sql) {
  const rows = await sql(`SELECT page, source, COUNT() AS visits, SUM(IF(pv = 1, 1, 0)) AS one, SUM(IF(pv = 1 AND acts = 0, 1, 0)) AS quiet FROM (SELECT blob9 AS sid, argMin(blob1, ${FIRST}) AS page, argMin(blob2, ${FIRST}) AS source, SUM(IF(blob14 = '', _sample_interval, 0)) AS pv, SUM(IF(blob14 = '', 0, 1)) AS acts FROM ${DATASET} WHERE index1 = '${site}' AND ${win(w)} AND blob9 != '' GROUP BY sid) WHERE pv > 0 GROUP BY page, source ORDER BY visits DESC LIMIT ${ENTRY_ROWS}`);
  const sum = (into, r) => { into.visits += num(r.visits); into.one += num(r.one); into.quiet += num(r.quiet); return into; };
  const by = (col, list = rows, name = String) => {
    const m = new Map();
    for (const r of list) { const k = name(r[col]); m.set(k, sum(m.get(k) || { k, visits: 0, one: 0, quiet: 0 }, r)); }
    return [...m.values()].sort((a, b) => b.visits - a.visits).slice(0, 10);
  };
  return { total: rows.reduce(sum, { visits: 0, one: 0, quiet: 0 }), page: by('page'), source: by('source', rows, shown), unknown: by('page', rows.filter((r) => shown(r.source) === UNKNOWN)).slice(0, 3) };
}
// Counts, not a percentage: "3 of 4 left" shows how little four visits say.
const entryRows = (list) => list.map((x) => ({ k: x.k, v: x.visits, one: x.one, quiet: x.quiet, n: `${x.one} of ${x.visits} left` }));
// Unknown says where those people landed: somebody who begins deep in the blog followed a link (docs/adr/0019).
const arrivalRows = (e) => entryRows(e?.source || []).map((x) => (x.k === UNKNOWN && e.unknown?.length ? { ...x, landed: e.unknown.map((p) => ({ k: p.k, v: p.visits })) } : x));

// Lists of where people came from: a page opened from the same site is no way in, so it is in neither.
const SOURCED = new Set(['sources', 'channels']);
async function panel(env, site, w, key, sql) {
  if (key === 'languages') return languages(site, w, sql);
  const col = PANELS[key], kind = KIND[key] || '';
  const from = `${base(site, win(w), kind)} AND ${col} != ''${SOURCED.has(key) ? ` AND ${col} != '${SAME_SITE.source}'` : ''}`, tail = ` ORDER BY v DESC LIMIT ${isOrg(site) ? 40 : 10}`; // the org page has more links than ten
  const rows = await sql(kind ? `SELECT ${col} AS k, SUM(_sample_interval) AS v ${from} GROUP BY k${tail}` : visitorsSql(from, { k: col }, tail));
  if (key === 'visitorlangs') return withShare(rows.map((r) => ({ k: nameOf(String(r.k)), code: String(r.k), flag: flagOf(String(r.k)), v: num(r.v) })), num((await sql(visitorsSql(base(site, win(w)))))[0]?.v));
  if (key === 'countries') return rows.map((r) => ({ k: String(r.k), flag: countryFlag(r.k), v: num(r.v) }));
  const name = SOURCED.has(key) ? shown : String;
  return rows.map((r) => ({ k: name(r.k), v: num(r.v) }));
}

// The newest events, pageviews, link clicks and custom events together, for the activity log. Looks back at most 7 days.
export async function siteLogs(env, site, { limit = 50, kind = '' } = {}, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default } = {}) {
  if (!validDomain(site)) return null;
  const n = Math.min(Math.max(Math.floor(Number(limit)) || 50, 1), 200);
  const only = kind === 'click' ? "AND blob14 = 'click'" : kind === 'event' ? "AND blob14 = 'event'" : kind === 'pageview' ? "AND blob14 = ''" : '';
  return cached(cache, `${site}/logs/${n}/${kind || 'all'}`, 20, async () => {
    const rows = await sql(`SELECT timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob2 AS source, blob4 AS country, blob12 AS city, blob5 AS browser, blob6 AS os, blob7 AS device, blob8 AS visitor, blob19 AS network, blob20 AS referrer FROM ${DATASET} WHERE index1 = '${site}' ${only} AND timestamp > NOW() - INTERVAL '7' DAY ORDER BY t DESC LIMIT ${n}`);
    return rows.map((r) => ({ t: `${String(r.t).slice(0, 19).replace(' ', 'T')}Z`, kind: r.kind === 'click' || r.kind === 'event' ? r.kind : 'pageview', path: String(r.path || ''), target: String(r.target || ''), source: sourceOf(r), country: String(r.country || ''), city: String(r.city || ''), browser: String(r.browser || ''), os: String(r.os || ''), device: String(r.device || ''), visitor: String(r.visitor || '').slice(0, 6), network: String(r.network || ''), referrer: String(r.referrer || '') }));
  });
}

// What the search box looks in: page, source, country, browser, system, campaign, region, city, link or event, network, referrer.
const SEARCHED = ['blob1', 'blob2', 'blob4', 'blob5', 'blob6', 'blob10', 'blob11', 'blob12', 'blob15', 'blob19', 'blob20'];
export const SEARCH_ROWS = 50;
/** The words of a search, safe inside a quoted LIKE. Only letters, digits and a few signs are left; no quote, % or backslash. */
export const searchWords = (q) => [...new Set(String(q || '').toLowerCase().slice(0, 80).replace(/[^\p{L}\p{N}\p{M} ./:_-]/gu, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)))].slice(0, 5);

// The newest visits, clicks and events of the last 30 days in which every word is found, over one or many sites, in one read.
// "as47898" is one network and not every number that starts the same.
export async function searchVisits(env, domains, q, { sql = (x) => runSql(env, x), cache = globalThis.caches?.default } = {}) {
  const words = searchWords(q);
  // An org page repeats visits already read from the site they opened.
  const list = domains.filter((d) => validDomain(d) && (domains.length === 1 || !isOrg(d))).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!list.length || words.join('').length < 2) return { words, truncated: false, events: [] };
  const found = words.map((w) => (/^as\d+$/.test(w) ? `(lower(blob19) LIKE '${w} %' OR lower(blob19) = '${w}')` : `(${SEARCHED.map((c) => `lower(${c}) LIKE '%${w}%'`).join(' OR ')}${UNKNOWN.toLowerCase() === w ? ` OR (blob14 = '' AND blob2 = '${NO_SOURCE.source}')` : ''})`)).join(' AND ');
  return cached(cache, `search/${encodeURIComponent(words.join(' '))}/${list.join(',')}`, 60, async () => {
    const rows = await sql(`SELECT index1 AS site, timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob2 AS source, blob4 AS country, blob12 AS city, blob5 AS browser, blob6 AS os, blob19 AS network FROM ${DATASET} WHERE index1 IN (${list.map((d) => `'${d}'`).join(', ')}) AND ${found} AND timestamp > NOW() - INTERVAL '30' DAY ORDER BY t DESC LIMIT ${SEARCH_ROWS}`);
    const text = (r, keys) => Object.fromEntries(keys.map((k) => [k, String(r[k] || '')]));
    return { words, truncated: rows.length >= SEARCH_ROWS, crawlers: crawlerCount(), events: rows.map((r) => ({ t: `${String(r.t).slice(0, 19).replace(' ', 'T')}Z`, kind: r.kind === 'click' || r.kind === 'event' ? r.kind : 'pageview', ...text(r, ['site', 'path', 'target', 'source', 'country', 'city', 'browser', 'os', 'network']), source: sourceOf(r) })) };
  });
}

// Visitors who may be stuck, over one or many sites, in one read. The newest STUCK_ROWS data points of at most 7 days:
// with more, the oldest are not read and `truncated` says so.
export const STUCK_ROWS = 5000;
/**
 * Whether anything is stored at all, for GEL (docs/adr/0012). rows: newest first. lastStored: the hour of the newest one, or null. quietHours: the longest
 * time between two of them, from hour to hour. Only hours, so neither is anybody's visit.
 */
export function storing(rows) {
  const hours = rows.map((r) => Date.parse(`${String(r.t).slice(0, 13).replace(' ', 'T')}:00:00Z`));
  const quiet = hours.reduce((most, h, i) => (i ? Math.max(most, hours[i - 1] - h) : 0), 0) / 3600e3;
  return { lastStored: hours.length ? new Date(hours[0]).toISOString().replace('.000Z', 'Z') : null, quietHours: quiet };
}
export async function stuckVisitors(env, domains, { days = 7 } = {}, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, ttl = 120 } = {}) {
  // An org page repeats visits already read from the site they opened.
  const list = domains.filter((d) => validDomain(d) && !isOrg(d)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const n = Math.min(Math.max(Math.floor(Number(days)) || 7, 1), 7);
  if (!list.length) return { days: n, truncated: false, issues: [], visitors: [] };
  return cached(cache, `stuck/3/${ttl}/${n}/${list.join(',')}`, ttl, async () => {
    const rows = await sql(`SELECT index1 AS site, timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob2 AS source, blob4 AS country, blob12 AS city, blob5 AS browser, blob6 AS os, blob8 AS visitor, blob9 AS sid FROM ${DATASET} WHERE index1 IN (${list.map((d) => `'${d}'`).join(',')}) AND timestamp > NOW() - INTERVAL '${n}' DAY ORDER BY t DESC LIMIT ${STUCK_ROWS}`);
    return { days: n, truncated: rows.length >= STUCK_ROWS, issues: issuesOf(rows), visitors: stuckJourneys(rows) };
  });
}

// Click counts of the busiest page, from D1: at most 30 days back, cached for an hour to spare row reads.
// An error is not cached and only costs this one sentence.
async function busiestClicks(env, site, w, page, cache) {
  if (!page) return null;
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const start = w.from ?? w.end - (w.n - 1) * 864e5;
  const since = Math.max(start, w.end - 29 * 864e5);
  const rows = await cached(cache, `${site}/${w.key}/deadclicks${encodeURI(page)}`, 3600, () => deadByDevice(env, site, page, day(since), day(w.end))).catch(() => []);
  // Say the period only when it is shorter than the one on screen.
  return { page, rows, days: since > start ? 30 : 0 };
}

// Each piece (the overview, then every panel) is cached on its own, so opening another tab costs one query, not seven.
export async function cached(cache, name, ttl, make) {
  const key = new Request(`https://stats.invalid/v8/${name}`);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  const value = await make();
  await cache?.put(key, new Response(JSON.stringify(value), { headers: { 'cache-control': `max-age=${ttl}` } })).catch(() => {});
  return value;
}

// `sql` and `cache` are injectable for tests. `from`, `to` (epoch ms) and `by` (hour, day or week) pick a custom window and interval.
export async function siteStats(env, site, range, parts, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, from, to, by } = {}) {
  if (!validDomain(site)) return null;
  const w = resolveWindow({ range, from, to, by });
  if (!w) return null;
  const want = [...new Set(parts.filter((p) => PANELS[p] || DERIVED.includes(p)))];
  // "Current visitors" is cached for 15 seconds, not for the window's TTL, or it shows 0 for ten minutes after you open the site.
  const [main, live] = await Promise.all([
    cached(cache, `${site}/${w.key}/overview`, w.ttl, () => overview(env, site, w, sql)),
    cached(cache, `${site}/live`, 15, async () => num((await sql(`SELECT COUNT(DISTINCT ${VISITOR}) AS v ${base(site, "timestamp > NOW() - INTERVAL '5' MINUTE")}`))[0]?.v)),
  ]);
  // Every visit to an org page is one click on a link, so it always "bounces" and has no length: say nothing.
  if (isOrg(site)) for (const x of [main.current, main.previous]) Object.assign(x, { bounceRate: null, duration: null });
  if (isOrg(site)) main.bounceChange = null;
  const out = { site, range: w.from != null ? 'custom' : range, ...main, live, panels: {} };
  // One read per list even when the page and the insights both want it.
  const asked = new Map();
  // No answer is no list and no totals. The rest of the page does not wait for it to work.
  const entry = () => asked.get('entries') || asked.set('entries', cached(cache, `${site}/${w.key}/entries`, w.ttl, () => entries(site, w, sql)).catch(() => null)).get('entries');
  const list = (p) => ENTRY[p] ? entry().then((e) => (p === 'arrivals' ? arrivalRows(e) : entryRows(e?.[ENTRY[p]] || []))) : asked.get(p) || asked.set(p, cached(cache, `${site}/${w.key}/${p}`, w.ttl, () => panel(env, site, w, p, sql))).get(p);
  await Promise.all(want.filter((p) => p !== 'insights').map(async (p) => { out.panels[p] = await list(p); }));
  if (want.some((p) => ENTRY[p]) && !isOrg(site)) out.entries = (await entry())?.total ?? null;
  if (want.includes('insights') && !isOrg(site)) {
    // Extra: if a list cannot be read, the numbers still show without the sentences.
    out.insights = await Promise.all([...['pages', 'sources', 'links'].map(list), entry()])
      .then(async ([pages, sources, links, start]) => insights(main, { pages, sources, links, start, clicks: await busiestClicks(env, site, w, pages[0]?.k, cache) }))
      .catch(() => null);
  }
  return out;
}

// The sites page: visitors of every site (a chart per day, and a total that counts a person who comes back once), this 30 days and the 30 before, in the same windows as the site view.
export async function sitesOverview(env, domains, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default } = {}) {
  // Plain code-unit order, as the default sort() gives: "10.x" sorts before "9.x".
  const list = domains.filter(validDomain).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!list.length) return [];
  return cached(cache, `sites/${list.join(',')}`, 300, async () => {
    const sites = list.map((d) => `'${d}'`).join(',');
    const daily = (w) => sql(`SELECT index1 AS site, toStartOfInterval(timestamp, INTERVAL '1' DAY) AS t, COUNT(DISTINCT ${VISITOR}) AS v, MAX(timestamp) AS last FROM ${DATASET} WHERE index1 IN (${sites}) AND blob14 = '' AND ${w} GROUP BY site, t ORDER BY t`);
    const month = { n: 30 };
    const total30 = (w) => sql(visitorsSql(`FROM ${DATASET} WHERE index1 IN (${sites}) AND blob14 = '' AND ${w}`, { site: 'index1' }));
    const [rows, oldRows, totals, oldTotals, langRows, pathRows, bounceRows] = await Promise.all([
      daily(win(month)),
      daily(win(month, true)),
      total30(win(month)),
      total30(win(month, true)),
      // The languages are extra: if these two fail the cards still show without them.
      sql(visitorsSql(`FROM ${DATASET} WHERE index1 IN (${sites}) AND blob14 = '' AND blob16 != '' AND timestamp > NOW() - INTERVAL '30' DAY`, { site: 'index1', k: 'blob16' }, ' ORDER BY v DESC LIMIT 500')).catch(() => []),
      sql(`SELECT index1 AS site, blob1 AS k FROM ${DATASET} WHERE index1 IN (${sites}) AND blob14 = '' AND blob1 LIKE '/__/%' AND timestamp > NOW() - INTERVAL '30' DAY GROUP BY site, k LIMIT 500`).catch(() => []),
      // The same visits and the same rule as a site's own page. Without it the cards show no bounce rate.
      sql(`SELECT site, COUNT() AS sessions, SUM(IF(pv = 1, 1, 0)) AS bounces FROM (SELECT index1 AS site, blob9 AS sid, SUM(_sample_interval) AS pv FROM ${DATASET} WHERE index1 IN (${sites}) AND blob14 = '' AND ${win(month)} AND blob9 != '' GROUP BY site, sid) GROUP BY site`).catch(() => []),
    ]);
    const toAdd = languagesToAdd(langRows, pathRows);
    // The newest data point per site puts the most recently visited site first.
    const lastOf = (rows_) => rows_.reduce((m, r) => { const t = r.last ? Date.parse(`${String(r.last).slice(0, 19).replace(' ', 'T')}Z`) : 0; return Number.isFinite(t) && t > m ? t : m; }, 0);
    const now = Date.now();
    const out = list.map((domain) => {
      const mine = rows.filter((r) => r.site === domain);
      const days = fillSeries(mine, '30d', now).map((d) => d.v);
      const old = oldRows.filter((r) => r.site === domain);
      const of = (list_) => num(list_.find((r) => r.site === domain)?.v);
      const before = of(oldTotals);
      const total = of(totals);
      const b = bounceRows.find((r) => r.site === domain);
      // A visit to an org page is one click on a link: a bounce rate would say nothing.
      const visits = isOrg(domain) ? 0 : num(b?.sessions);
      const bounceRate = visits ? Math.round((num(b.bounces) / visits) * 100) : null;
      return { visits, bounceRate, domain, name: siteName(domain), total, previous: before, change: before ? Math.round(((total - before) / before) * 100) : null, days, last: lastOf([...old, ...mine]), add: isOrg(domain) ? [] : toAdd.get(domain) || [] };
    });
    // Most recently visited first; sites with no visits keep their alphabetical order at the end.
    return out.sort((a, b) => b.last - a.last);
  });
}
