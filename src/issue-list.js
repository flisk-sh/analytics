// The Issues list over many days (docs/adr/0016). "Visitors who may be stuck" reads the newest STUCK_ROWS records; on a busy week that is less
// than the week, and an issue was gone before its time. Here Analytics Engine first finds the visitors who can have a problem at all, over all
// the days, and only their steps are read. So how many others came does not matter.
import { MAX_ISSUES, NOT_PRESSED_NAMES, PAGE_PEOPLE, asksKnown, goesToGel, issuesOf } from './issues.js';
import { isOrg } from './org.js';
import { DATASET, cached, runSql, storing, validDomain } from './stats.js';

export const ISSUE_DAYS = 30;
export const RECENT_DAYS = 7; // `recent` counts these, and `quietHours` is measured over them
export const FOUND_ROWS = 3000; // pages of visitors that can hold a problem
export const VISITORS = 900; // visitors whose steps are read, newest first
export const PART = 150; // visitors in one read
export const PART_ROWS = 5000;
const HASH = /^[0-9a-f]{1,16}$/;
const quoted = (list) => list.map((x) => `'${x}'`).join(', ');

/** Every visitor and page where one of the signs of src/issues.js is possible. It finds too many, never too few: issuesOf() decides. */
export const foundSql = (from) => {
  const press = `blob14 = 'event' AND blob15 NOT IN (${quoted(NOT_PRESSED_NAMES)})`;
  return `SELECT index1 AS site, blob8 AS visitor, blob1 AS path, MAX(timestamp) AS seen, `
    + `SUM(IF(blob14 = '', 1, 0)) AS views, SUM(IF(${press}, 1, 0)) AS presses, `
    + `SUM(IF(blob14 = 'event' AND (blob15 LIKE '%stuck%' OR blob15 LIKE '%_fail%' OR blob15 LIKE '%error%'), 1, 0)) AS failed, `
    + `SUM(IF(blob14 = '' AND (blob1 LIKE '%/faq%' OR blob1 LIKE '%/troubleshooting%'), 1, 0)) AS help `
    + `${from} GROUP BY site, visitor, path `
    // A button that leads nowhere opens its own page once more, so that page was seen twice.
    + `HAVING failed > 0 OR help > 0 OR presses >= 3 OR (presses >= 1 AND views >= 2) OR (views >= 4 AND path != '/') ORDER BY seen DESC LIMIT ${FOUND_ROWS}`;
};

/** On which days three people or more opened these pages. A visitor code is one person only within a day. */
const knownSql = (from, issues) => `SELECT index1 AS site, blob1 AS path, toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, COUNT(DISTINCT blob8) AS v ${from} `
  + `AND blob14 = '' AND blob1 IN (${quoted([...new Set(issues.map((i) => i.path))])}) GROUP BY site, path, day HAVING v >= ${PAGE_PEOPLE} LIMIT 2000`;

/**
 * `forGel`: only what GEL gets, and when something was last stored (storing() in src/stats.js). Returns { days, truncated, issues }.
 * An issue has `people` over all the days and `recent`, those of the last RECENT_DAYS. Both count one person on one day: nobody is recognised on another day.
 * `gel` says whether GEL gets it (goesToGel in src/issues.js).
 */
export async function issueList(env, domains, { days = ISSUE_DAYS, forGel = false } = {}, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, ttl = 1800, now = Date.now() } = {}) {
  const list = domains.filter((d) => validDomain(d) && !isOrg(d)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!list.length) return { days, truncated: false, ...(forGel && storing([])), issues: [] };
  return cached(cache, `issues/2/${days}/${forGel ? 'gel/' : ''}${list.join(',')}`, ttl, async () => {
    const since = (n) => `FROM ${DATASET} WHERE index1 IN (${quoted(list)}) AND timestamp > NOW() - INTERVAL '${n}' DAY`, from = since(days);
    const [found, stored] = await Promise.all([
      sql(foundSql(from)),
      forGel ? sql(`SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS t, COUNT() AS n ${since(RECENT_DAYS)} GROUP BY t ORDER BY t DESC LIMIT ${RECENT_DAYS * 24 + 1}`) : null,
    ]);
    const all = [...new Set(found.map((r) => r.visitor).filter((v) => HASH.test(v)))], ids = all.slice(0, VISITORS), parts = [];
    for (let i = 0; i < ids.length; i += PART) parts.push(ids.slice(i, i + PART));
    const steps = await Promise.all(parts.map((p) => sql(`SELECT index1 AS site, timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob8 AS visitor, blob9 AS sid ${from} AND blob8 IN (${quoted(p)}) ORDER BY t DESC LIMIT ${PART_ROWS}`)));
    const truncated = found.length >= FOUND_ROWS || all.length > VISITORS || steps.some((s) => s.length >= PART_ROWS);
    const issues = issuesOf(steps.flat(), { since: now - RECENT_DAYS * 864e5, max: Infinity }), ask = issues.filter(asksKnown).slice(0, MAX_ISSUES);
    const known = new Set((ask.length ? await sql(knownSql(from, ask)) : []).map((r) => `${r.site}|${r.path}`));
    for (const i of issues) { if (known.has(`${i.site}|${i.path}`)) i.known = true; i.gel = goesToGel(i); }
    // Cut last: what GEL does not get must not push out what it does.
    return { days, truncated, ...(forGel && storing(stored)), issues: issues.filter((i) => i.gel || !forGel).slice(0, MAX_ISSUES) };
  });
}
