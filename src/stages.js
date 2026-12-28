// /stages and /api/stages: in which stage every product is, and what it chases next (docs/adr/0025, flisk-sh/gel ADR 0114).
// Only for Flisk's own people. GEL publishes the stages and whether a product holds up; the visitors are counted here and never leave.
import { fmt } from './limits.js';
import { stagesChart } from './stages-chart.js';
import { isOrg } from './org.js';
import { DATASET, cached, comebackSql, runSql, validDomain, visitorsSql } from './stats.js';
import { esc, layout, shell } from './ui.js';

const HEALTH = 'https://raw.githubusercontent.com/flisk-sh/gel/site-watch/site-health.json';
const DAY = 86400_000;
/** A stage falls after this long below its line, so one bad day changes nothing. */
export const GRACE_DAYS = 14;
const OLD_HEALTH = 2 * DAY; // GEL writes every 6 hours; older than this it says nothing about now

const num = (v) => Math.round(Number(v) || 0);
const at = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const midnight = (now) => Math.floor(now / DAY) * DAY;

/** Per site: `weeks`, the people of the last six weeks, newest first; `month` and `days`, the people and the days with a visit of 30 days, now and two weeks ago. */
export async function use(domains, now, sql) {
  const end = midnight(now), list = domains.filter((d) => validDomain(d) && !isOrg(d));
  const out = new Map(list.map((d) => [d, { weeks: Array(6).fill(0), month: [0, 0], days: [0, 0] }]));
  if (!list.length) return new Map();
  const from = (a, b) => `FROM ${DATASET} WHERE index1 IN (${list.map((d) => `'${d}'`).join(', ')}) AND blob14 = '' AND timestamp >= toDateTime('${at(end - a * DAY)}') AND timestamp < toDateTime('${at(end - b * DAY)}')`;
  const people = (a, b) => visitorsSql(from(a, b), { site: 'index1' }, ' LIMIT 1000');
  const days = (a, b) => `SELECT index1 AS site, COUNT(DISTINCT toStartOfInterval(timestamp, INTERVAL '1' DAY)) AS v ${from(a, b)} GROUP BY site LIMIT 1000`;
  const fill = async (q, put) => { for (const r of await sql(q)) { const u = out.get(r.site); if (u) put(u, num(r.v)); } };
  await Promise.all([
    ...[0, 1, 2, 3, 4, 5].map((i) => fill(people((i + 1) * 7, i * 7), (u, v) => { u.weeks[i] = v; })),
    ...[0, 1].flatMap((i) => [
      fill(people(30 + i * GRACE_DAYS, i * GRACE_DAYS), (u, v) => { u.month[i] = v; }),
      fill(days(30 + i * GRACE_DAYS, i * GRACE_DAYS), (u, v) => { u.days[i] = v; }),
    ]),
  ]);
  return out;
}

/** Per site: which share of the people, in percent, came back a week or more after their first visit, in the last four weeks and in the four that ended two weeks ago. Null where nobody was there long enough to come back. A visit without a network name can't be recognised later, so it is left out. */
export async function comeback(domains, now, sql) {
  const list = domains.filter((d) => validDomain(d) && !isOrg(d)), out = new Map(list.map((d) => [d, [null, null]]));
  if (!list.length) return out;
  await Promise.all([0, 1].map(async (i) => {
    const end = midnight(now) - i * GRACE_DAYS * DAY;
    const rows = await sql(comebackSql(`FROM ${DATASET} WHERE index1 IN (${list.map((d) => `'${d}'`).join(', ')}) AND blob14 = '' AND blob19 != '' AND timestamp >= toDateTime('${at(end - 28 * DAY)}') AND timestamp < toDateTime('${at(end)}')`, end, ' LIMIT 1000'));
    for (const r of rows) { const v = out.get(r.site); if (v && num(r.n) > 0) v[i] = Math.floor((num(r.back) / num(r.n)) * 100); }
  }));
  return out;
}

// What GEL's file may say about finished (GEL ADR 0110). It goes into a query, so it is checked here again: small letters, digits and . _ - / *, in a page @ too, and nothing else.
const PATTERN = /^[a-z0-9*][a-z0-9._/*-]{2,79}$/, PAGE = /^\/[a-z0-9@._/*-]{2,79}$/;
const patterns = (v, form = PATTERN, blob = 'blob15') => (Array.isArray(v) ? v : []).filter((p) => typeof p === 'string' && form.test(p)).slice(0, 10).map((p) => `${blob} LIKE '${p.replaceAll('*', '%')}'`);

/** Per site that says what finished is: the people who finished in each of the last six weeks, newest first. `sites` is that of site-health.json. */
export async function finished(domains, sites, now, sql) {
  const end = midnight(now), out = new Map(), parts = [];
  for (const d of domains) {
    if (!validDomain(d) || isOrg(d)) continue;
    const event = patterns(sites[d]?.finished?.event), click = patterns(sites[d]?.finished?.click), page = patterns(sites[d]?.finished?.page, PAGE, 'blob1');
    const kinds = [event.length && `(blob14 = 'event' AND (${event.join(' OR ')}))`, click.length && `(blob14 = 'click' AND (${click.join(' OR ')}))`, page.length && `(blob14 = '' AND (${page.join(' OR ')}))`].filter(Boolean);
    if (!kinds.length) continue;
    out.set(d, Array(6).fill(0));
    parts.push(`(index1 = '${d}' AND (${kinds.join(' OR ')}))`);
  }
  if (!parts.length) return out;
  await Promise.all([0, 1, 2, 3, 4, 5].map(async (i) => {
    const rows = await sql(`SELECT index1 AS site, COUNT(DISTINCT blob8) AS v FROM ${DATASET} WHERE index1 IN (${[...out.keys()].map((d) => `'${d}'`).join(', ')}) AND timestamp >= toDateTime('${at(end - (i + 1) * 7 * DAY)}') AND timestamp < toDateTime('${at(end - i * 7 * DAY)}') AND (${parts.join(' OR ')}) GROUP BY site LIMIT 1000`);
    for (const r of rows) { const weeks = out.get(r.site); if (weeks) weeks[i] = num(r.v); }
  }));
  return out;
}

const whole = (v) => v === undefined || (Number.isInteger(v) && v > 0);
/** Pure: the product stages of site-health.json, the first one first. A list that cannot be read gives none, because they could be wrong. */
export function stagesOf(health) {
  const stages = health?.stages;
  const fine = Array.isArray(stages) && stages.length > 1 && stages.every((l) => /^[a-z]{3,20}$/.test(l?.key) && typeof l.name === 'string' && typeof l.means === 'string' && l.needs && ['people', 'days', 'week', 'weeks', 'returning'].every((k) => whole(l.needs[k])) && !((l.needs.week || l.needs.finished) && !(l.needs.weeks <= 4)));
  if (!fine) throw new Error("GEL's site-health.json has no stages");
  return stages;
}

const holding = (h, now) => Boolean(h?.holds || (h?.held && now - Date.parse(h.held) <= GRACE_DAYS * DAY));
const EITHER = [0, 1]; // now, or two weeks ago: a stage falls only when both are below its line

/** Pure: what a product lacks for one stage, first the thing that takes the longest. `windows` and `holds` say what counts as there: by default with the two weeks of grace. */
function lacking(needs, u, h, now, done, windows = EITHER, holds = holding(h, now)) {
  const all = (list, i, n) => list.slice(i * (GRACE_DAYS / 7), i * (GRACE_DAYS / 7) + needs.weeks).every((v) => v >= n);
  const good = (list, n) => list.slice(0, needs.weeks).filter((v) => v >= n).length;
  const out = [];
  if (needs.people && !u) out.push('Nobody counts its visitors');
  else if (needs.people && !windows.some((i) => u.month[i] >= needs.people && u.days[i] >= (needs.days ?? 0))) out.push(needs.days ? `${needs.people} people on ${needs.days} days in a month (now ${fmt(u.month[0])} on ${u.days[0]})` : `${needs.people} people in a month (now ${fmt(u.month[0])})`);
  if (needs.week && !windows.some((i) => all(u.weeks, i, needs.week))) out.push(`${needs.week} people in each of ${needs.weeks} weeks (now ${good(u.weeks, needs.week)} of ${needs.weeks})`);
  if (needs.finished && !done) out.push('A count of people who finished what they came for');
  else if (needs.finished && !windows.some((i) => all(done, i, 1))) out.push(`Somebody who finished in each of ${needs.weeks} weeks (now ${good(done, 1)} of ${needs.weeks})`);
  if (needs.returning && !windows.some((i) => (u?.back?.[i] ?? -1) >= needs.returning)) out.push(`${needs.returning}% of the people come back after a week or more (now ${u?.back?.[0] == null ? 'not known' : `${u.back[0]}%`})`);
  if (needs.holds && !holds) out.push(...(h?.why?.length ? h.why : ['Not known if it holds up']));
  return out;
}

/**
 * Pure: one product → { stage, chase, next }: its stage, the one it chases (null in the last) and what is missing for that one. `u` is an entry of use(), or null
 * where no visitor is counted; `h` one of site-health.json; `done` an entry of finished(), or nothing where the product does not say what finished is.
 */
export function stageOf(stages, u, h, now, done) {
  for (let i = 1; i < stages.length; i++) {
    const next = lacking(stages[i].needs, u, h, now, done);
    if (next.length) return { stage: stages[i - 1].key, chase: stages[i].key, next, ...falling(stages.slice(1, i), u, h, now, done) };
  }
  return { stage: stages.at(-1).key, chase: null, next: [], ...falling(stages.slice(1), u, h, now, done) };
}

/**
 * Pure: {} or { falls: { by, why } } for a product that has its stage only through the two weeks of grace: what it lacks today for the stages it has (`has`),
 * and the last day before it falls if nothing changes (docs/adr/0029).
 */
function falling(has, u, h, now, done) {
  const why = [...new Set(has.flatMap((s) => lacking(s.needs, u, h, now, done, [0], h?.holds === true)))];
  if (!why.length) return {};
  const numbers = has.some((s) => lacking({ ...s.needs, holds: false }, u, h, now, done, [0]).length);
  const sick = h?.holds !== true && has.some((s) => s.needs.holds) && h?.held;
  const by = Math.min(...[numbers && now + GRACE_DAYS * DAY, sick && Date.parse(h.held) + GRACE_DAYS * DAY].filter(Boolean));
  return { falls: { by: new Date(by).toISOString().slice(0, 10), why } };
}

/** `products`, best first, each with its `rank`: 1, 2, 2, 4 by stage, then people, then days with a visitor. Null where nobody counts. `order` gives the place of a stage. */
export function ranked(products, order) {
  const by = (a, b) => order(b.stage) - order(a.stage) || (b.people ?? -1) - (a.people ?? -1) || (b.days ?? -1) - (a.days ?? -1);
  const sorted = products.toSorted((a, b) => by(a, b) || (a.site < b.site ? -1 : 1)), counted = sorted.filter((p) => p.people !== null);
  return sorted.map((p) => ({ ...p, rank: p.people === null ? null : counted.findIndex((q) => by(p, q) === 0) + 1 }));
}

/**
 * Everything the page and its chart show, and the answer of GET /api/stages: { at, stages, axes, products }, best product first. A product is
 * { site, rank, repo, stage, chase, next, people, days, weeks, returning, finished, what, holds, ends, over, lacks, falls }: `people` and `days` of 30 days and `weeks`, newest first, are null
 * where nobody counts, and so is `rank` (docs/adr/0028); `returning` is the share in percent who came back after a week or more; `finished` is per week too; `ends` is the last day of a try (GEL ADR 0109). Without GEL's file nothing is known to hold up, so there is no list.
 */
export async function productStages(env, domains, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, fetchImpl = fetch, now = Date.now() } = {}) {
  return cached(cache, `stages/4/${domains.length}`, 3600, async () => {
    const res = await fetchImpl(HEALTH, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`GEL's site-health.json answered ${res.status}`);
    const health = await res.json();
    if (!(now - Date.parse(health.at) <= OLD_HEALTH)) throw new Error(`GEL's site-health.json is from ${String(health.at).slice(0, 30)}`);
    const stages = stagesOf(health), order = (key) => stages.findIndex((l) => l.key === key), works = stages.findIndex((l) => l.needs.holds);
    const known = domains.filter((d) => Object.hasOwn(health.sites, d));
    const [used, did, back] = await Promise.all([use(known, now, sql), finished(known, health.sites, now, sql), comeback(known, now, sql).catch((e) => { console.error('comeback failed', String(e?.message ?? e).slice(0, 200)); return new Map(); })]);
    const products = Object.entries(health.sites).map(([site, h]) => {
      const u = used.has(site) ? { ...used.get(site), back: back.get(site) } : null;
      // A site behind a bot check can't be looked at, so people who were on it this week are the proof (docs/adr/0030).
      const seen = h.behind === true && u?.weeks[0] > 0 ? { ...h, holds: true } : h;
      const done = did.get(site), is = stageOf(stages, u, seen, now, done);
      const ends = order(is.stage) < works && /^\d{4}-\d\d-\d\d$/.test(h.ends) ? h.ends : null;
      return { site, repo: h.repo, ...is, people: u && u.month[0], days: u && u.days[0], weeks: u && u.weeks.slice(0, 4), returning: u && (u.back?.[0] ?? null), finished: done?.slice(0, 4) ?? null, what: done ? String(h.finished.what ?? '').slice(0, 80) : '', holds: holding(seen, now), ends, over: ends !== null && ends < new Date(now).toISOString().slice(0, 10), lacks: h.lacks ?? [] };
    });
    return { at: health.at, stages, axes: { x: { field: 'people', label: 'People in 30 days', scale: 'log' }, y: { field: 'days', label: 'Days with a visitor, of 30', scale: 'linear' } }, products: ranked(products, order) };
  });
}

const CSS = `<style>.lvk{display:flex;gap:48px;flex-wrap:wrap;padding:22px}.lvk p{margin:0}.lvk b{display:block;font:800 34px/1.1 var(--serif);letter-spacing:-.03em}.lvk span,.lvt small{color:var(--dim)}
.lvw{overflow-x:auto}.lvt{width:100%;border-collapse:collapse;font-size:13.5px}.lvt th,.lvt td{padding:10px 22px;border-top:1px solid var(--line);text-align:left;font-weight:400;vertical-align:top}.lvt thead th{color:var(--dim)}.lvt .n{text-align:right;font-variant-numeric:tabular-nums}.lvt td.nx{text-align:left}.lvt small{display:block}.lvt small.lvf{color:#d9642c}.lvr{display:inline-block;min-width:36px;color:var(--dim);font-weight:400;font-variant-numeric:tabular-nums}.lvt tbody th{font-weight:600}
.lvc{position:relative;padding:18px 22px 22px}.lvc svg{display:block;width:100%;min-width:760px;height:auto}.lvs{overflow-x:auto}.lvg{display:flex;flex-wrap:wrap;gap:8px 20px;margin:0 0 14px;padding:0;list-style:none;font-size:13px}.lvg svg{display:inline;width:11px;min-width:0;height:11px;margin-right:7px}.lvc p{margin:12px 0 0;color:var(--dim);font-size:13px}.lvc a:hover circle,.lvc a:focus-visible circle{stroke:var(--ink)}.lvm{list-style:none;margin:0;padding:0;font-size:13.5px}.lvm li{padding:10px 22px;border-top:1px solid var(--line)}.lvm small{color:var(--dim);margin-left:10px}.lvt tr:target{background:var(--panel2)}
.lvn{padding:0 24px 24px;color:var(--dim);max-width:760px}@media (max-width:700px){.lvt,.lvt tbody,.lvt tr,.lvt th,.lvt td{display:block}.lvt thead{display:none}.lvt tr{border-top:1px solid var(--line);padding:12px 16px}.lvt th,.lvt td,.lvt .n{border:0;padding:2px 0;text-align:left}.lvt .n::before{content:attr(data-l) ": ";color:var(--dim)}}</style>`;
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const row = (r) => `<tr id="${esc(r.site)}"><th scope="row">${r.rank == null ? '' : `<span class="lvr" title="Rank ${r.rank}">#${r.rank}</span> `}<a href="https://${esc(r.site)}">${esc(r.site)}</a>${r.ends ? `<small>${r.over ? 'The try is over: keep it or retire it?' : `Try until ${day(r.ends)}`}</small>` : ''}</th><td class="n" data-l="People, 30 days">${r.people === null ? 'not counted' : `${fmt(r.people)}<small>on ${r.days} days</small>`}</td><td class="n" data-l="People, last 7 days">${r.weeks === null ? 'not counted' : fmt(r.weeks[0])}${r.finished === null ? '' : `<small>${fmt(r.finished[0])} finished</small>`}${r.returning == null ? '' : `<small>${r.returning}% come back</small>`}</td><td class="n nx" data-l="Missing">${r.next.map(esc).join('<br>')}${r.falls ? `<small class="lvf">Falls by ${day(r.falls.by)}: ${esc(r.falls.why.join('; '))}</small>` : ''}${r.what ? `<small>Finished: ${esc(r.what)}</small>` : ''}${r.lacks.length ? `<small>GEL will add: ${esc(r.lacks.join(', '))}</small>` : ''}</td></tr>`;

// What moved: a product that climbed or fell in the last 90 days (docs/adr/0026).
function moved({ stages, since, moves = [] }) {
  if (!since) return '';
  const at = (key) => stages.findIndex((l) => l.key === key), name = (key) => esc(stages[at(key)]?.name ?? key);
  const list = moves.map((m) => `<li><b>${esc(m.site)}</b> ${at(m.to) > at(m.from) ? 'climbed' : 'fell'} from ${name(m.from).toLowerCase()} to ${name(m.to).toLowerCase()}<small>${day(m.day)}</small></li>`).join('');
  return `<section class="logs"><header class="tabs ltabs"><h2 class="ht">What moved</h2><span class="hl m">Since ${day(since)}</span></header>${list ? `<ul class="lvm">${list}</ul>` : '<div class="empty">Nothing has moved yet.</div>'}</section>`;
}

export function stagesPage(login, data) {
  const of = (key) => data.products.filter((r) => r.stage === key);
  const part = ({ key, name, means }, next) => {
    const rows = of(key);
    return `<section class="logs"><header class="tabs ltabs"><h2 class="ht">${esc(name)}</h2><span class="hl m">${esc(means)}</span></header>${rows.length ? `<div class="lvw"><table class="lvt"><thead><tr><th scope="col">Product</th><th scope="col" class="n">People, 30 days</th><th scope="col" class="n">Last 7 days</th><th scope="col">${next ? `Chases ${esc(next.toLowerCase())}. Still missing` : 'Nothing is missing'}</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>` : '<div class="empty">None yet.</div>'}</section>`;
  };
  const down = data ? [...data.stages].reverse() : [];
  const numbers = !data ? '<section class="logs"><div class="empty">Could not load the stages. Reload in a minute.</div></section>'
    : `<section class="logs"><header class="tabs ltabs"><h2 class="ht">All ${data.products.length} live products</h2></header><div class="lvk">${down.map((l) => `<p><b>${of(l.key).length}</b><span>${esc(l.name)}</span></p>`).join('')}</div>${stagesChart(data)}</section>${moved(data)}${down.map((l, i) => part(l, down[i - 1]?.name)).join('')}`; // from the last one: the one before is the one to chase
  const inner = `<div class="ph"><div><div class="m" style="color:var(--dim);margin-bottom:10px">Growth / Analytics</div><h1>Product stages</h1><p class="sub">Where every product stands, and what it chases next. A stage is earned by numbers, and nobody types it in.</p></div></div>${numbers}<p class="lvn">It holds up when the site works, the default branch is green, and at most 10% of the commits had a red run. Where a bot check hides the site, people who were on it in the last 7 days are the proof that it works. A stage falls after two weeks below its line, and until then the line under "Missing" says by when. The rank goes by stage, then by people in 30 days, then by days with a visitor; a product that counts no visitors has none. A product before introduction has 60 days; to try longer, set "ends" in its docs/gel.json to a day at most 60 days away. An agent reads the same data at GET /api/stages.</p>`;
  return layout('Product stages · Flisk Analytics', shell(login, '', inner, '/stages', { own: true }), '', CSS);
}
