// The Issues list over many days (docs/adr/0016). "Visitors who may be stuck" reads the newest STUCK_ROWS records; on a busy week that is less
// than the week, and an issue was gone before its time. Here Analytics Engine first finds the visitors who can have a problem at all, over all
// the days, and only their steps are read. So how many others came does not matter.
import { NOT_PRESSED_NAMES, issuesOf } from './issues.js';
import { isOrg } from './org.js';
import { DATASET, cached, runSql, storing, validDomain } from './stats.js';

export const ISSUE_DAYS = 30;
export const GEL_DAYS = 7; // what the public list for GEL covers
export const FOUND_ROWS = 3000; // pages of visitors that can hold a problem
export const VISITORS = 900; // visitors whose steps are read, newest first
export const PART = 150; // visitors in one read
export const PART_ROWS = 5000;
const HASH = /^[0-9a-f]{1,16}$/;
// The place, network and kind of browser of a visit, as for the totals (docs/adr/0008).
const WHO = { country: 'blob4', city: 'blob12', browser: 'blob5', os: 'blob6', device: 'blob7', net: 'blob19' };
const quoted = (list) => list.map((x) => `'${x}'`).join(', ');

/** Every visitor and page where one of the signs of src/issues.js is possible. It finds too many, never too few: issuesOf() decides. */
export const foundSql = (from) => {
  const press = `blob14 = 'event' AND blob15 NOT IN (${quoted(NOT_PRESSED_NAMES)})`, who = Object.values(WHO);
  return `SELECT index1 AS site, blob8 AS visitor, blob1 AS path, ${Object.entries(WHO).map(([k, c]) => `${c} AS ${k}`).join(', ')}, MAX(timestamp) AS seen, `
    + `SUM(IF(blob14 = '', 1, 0)) AS views, SUM(IF(${press}, 1, 0)) AS presses, `
    + `SUM(IF(blob14 = 'event' AND (blob15 LIKE '%stuck%' OR blob15 LIKE '%_fail%' OR blob15 LIKE '%error%'), 1, 0)) AS failed, `
    + `SUM(IF(blob14 = '' AND (blob1 LIKE '%/faq%' OR blob1 LIKE '%/troubleshooting%'), 1, 0)) AS help `
    + `${from} GROUP BY site, visitor, path, ${who.join(', ')} `
    // A button that leads nowhere opens its own page once more, so that page was seen twice.
    + `HAVING failed > 0 OR help > 0 OR presses >= 3 OR (presses >= 1 AND views >= 2) OR (views >= 4 AND path != '/') ORDER BY seen DESC LIMIT ${FOUND_ROWS}`;
};

/**
 * `hours`: also say when something was last stored (storing() in src/stats.js). Returns { days, truncated, issues }.
 * An issue has `people` over all the days and `recent`, the people in the last GEL_DAYS.
 */
export async function issueList(env, domains, { days = ISSUE_DAYS, hours = false } = {}, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, ttl = 1800, now = Date.now() } = {}) {
  const list = domains.filter((d) => validDomain(d) && !isOrg(d)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!list.length) return { days, truncated: false, ...(hours && storing([])), issues: [] };
  return cached(cache, `issues/1/${days}/${hours ? 'h/' : ''}${list.join(',')}`, ttl, async () => {
    const from = `FROM ${DATASET} WHERE index1 IN (${quoted(list)}) AND timestamp > NOW() - INTERVAL '${days}' DAY`;
    const [found, stored] = await Promise.all([
      sql(foundSql(from)),
      hours ? sql(`SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS t, COUNT() AS n ${from} GROUP BY t ORDER BY t DESC LIMIT ${days * 24 + 1}`) : null,
    ]);
    const who = new Map();
    for (const r of found) {
      // A visit without a network name says too little to be put together with another one.
      if (HASH.test(r.visitor) && !who.has(r.visitor)) who.set(r.visitor, r.net ? Object.keys(WHO).map((k) => r[k]).join('|') : r.visitor);
    }
    const ids = [...who.keys()].slice(0, VISITORS), parts = [];
    for (let i = 0; i < ids.length; i += PART) parts.push(ids.slice(i, i + PART));
    const steps = await Promise.all(parts.map((p) => sql(`SELECT index1 AS site, timestamp AS t, blob14 AS kind, blob1 AS path, blob15 AS target, blob8 AS visitor, blob9 AS sid ${from} AND blob8 IN (${quoted(p)}) ORDER BY t DESC LIMIT ${PART_ROWS}`)));
    const truncated = found.length >= FOUND_ROWS || who.size > VISITORS || steps.some((s) => s.length >= PART_ROWS);
    return { days, truncated, ...(hours && storing(stored)), issues: issuesOf(steps.flat(), { who, since: now - GEL_DAYS * 864e5 }) };
  });
}
