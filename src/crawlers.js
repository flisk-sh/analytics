// Crawlers that no list names yet, found by what they do (docs/adr/0037): on one day, from one network and city, desktop Linux
// pages that came from nowhere, many of them and on several websites. Their visits are left out when the numbers are read.
export const CRAWLER_PAGES = 30;
export const CRAWLER_SITES = 3;
// Analytics Engine keeps three months, so one read finds every crawler whose visits are still there.
const DAYS = 90;
const TTL = 3600e3, RETRY = 600e3;
// Analytics Engine refuses a query over 10,000 characters.
export const MOST_SQL = 9500;
const KEY = 'https://crawlers.invalid/v1';

/** `where` is the dataset and what the read leaves out already; `nowhere` says that a page came from nowhere. A person who clicks a link gets "Same site" or a source, so nine of ten pages must have neither. */
export const crawlerSql = (dataset, where) => `SELECT blob19 AS network, blob12 AS city, toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, COUNT(DISTINCT index1) AS sites, SUM(IF(blob2 = 'Direct / None', 1, 0)) AS direct, COUNT() AS pages FROM ${dataset} WHERE ${where} AND blob14 = '' AND blob6 = 'Linux' AND blob7 = 'Desktop' AND blob19 != '' AND timestamp > NOW() - INTERVAL '${DAYS}' DAY GROUP BY network, city, day HAVING direct >= ${CRAWLER_PAGES} AND sites >= ${CRAWLER_SITES} AND direct * 10 >= pages * 9 ORDER BY day DESC LIMIT 100`;

let known = [];
let until = 0;
let worked = false;
export function resetCrawlers() { known = []; until = 0; worked = false; }
/** How many crawler days are left out, or null when they could not be looked for. */
export const crawlerCount = () => (worked ? known.length : null);

/** The crawlers, looked for at most once an hour: `ask` runs the query. When it fails, the numbers are shown with the last ones found. */
export async function findCrawlers(query, ask, { cache = globalThis.caches?.default, now = Date.now() } = {}) {
  if (now < until) return known;
  until = now + RETRY; // also keeps the next reads from asking while this one runs
  try {
    const stored = await cache?.match(new Request(KEY)).then((r) => r?.json()).catch(() => null);
    if (stored && now - stored.at < TTL) {
      known = stored.rows;
      until = stored.at + TTL;
    } else {
      known = (await ask(query)).map((r) => ({ network: String(r.network || ''), city: String(r.city || ''), day: String(r.day || '').slice(0, 10) })).filter((r) => r.network && /^\d{4}-\d\d-\d\d$/.test(r.day));
      until = now + TTL;
      await cache?.put(new Request(KEY), Response.json({ at: now, rows: known }, { headers: { 'cache-control': `max-age=${TTL / 1000}` } })).catch(() => {});
    }
    worked = true;
  } catch (e) {
    console.error('crawlers not looked for:', String(e?.message || e).replace(/[\r\n]+/g, ' ').slice(0, 300));
  }
  return known;
}

const lit = (v) => `'${String(v).replaceAll('\\', '').replaceAll("'", "''")}'`;
const at = (ms) => `toDateTime('${new Date(ms).toISOString().slice(0, 19).replace('T', ' ')}')`;
const rule = ({ network, city, day }) => {
  const from = Date.parse(`${day}T00:00:00Z`);
  return `(blob19 = ${lit(network)} AND blob12 = ${lit(city)} AND timestamp >= ${at(from)} AND timestamp < ${at(from + 86400e3)})`;
};
/** What leaves the crawlers out, in at most `room` characters: the newest come first and the oldest that do not fit are counted. */
export function notCrawlers(rows, nowhere, room = MOST_SQL) {
  const wrap = (list) => ` AND NOT (blob6 = 'Linux' AND blob7 = 'Desktop' AND ${nowhere} AND (${list.join(' OR ')}))`;
  const list = [];
  for (const r of rows) {
    if (wrap([...list, rule(r)]).length > room) break;
    list.push(rule(r));
  }
  return list.length ? wrap(list) : '';
}
