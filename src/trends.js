// The public list for trends.flisk.si: how many people opened a thing that one of our own catalogues lists (docs/adr/0013).
// It holds only a site, the thing's public id and a number of people from MIN_PEOPLE on. A page that can hold what a person
// typed is never read: only the exact shapes below are.
import { cached, DATASET, runSql, visitorsSql } from './stats.js';
import { publicTopics } from './topics.js';

export const MIN_PEOPLE = 5; // never lower (flisk-sh/trends ADR 0001); a test holds it
export const TREND_DAYS = 7;
const HOUR_DAYS = 2, DAY_DAYS = 30; // how far back the hours and the days go
const SHAPES = [
  { site: 'games.flisk.si', kind: 'play', like: '/play/%', id: /^\/play\/([a-z0-9][a-z0-9-]{0,99})$/ },
  // Our own films. A video from another source can be anything that somebody searched for.
  { site: 'videos.flisk.si', kind: 'watch', like: '/watch/vimeo/%', id: /^\/watch\/vimeo\/(?:[^/]+\/)?(\d{1,15})$/ },
  // These addresses can hold the name of a person who owns a repository, or anything that somebody put after the slash. So the
  // list has a code in place of the id: who has our catalogue can match it, and nobody can read it or write a text into it.
  { site: 'ranker.flisk.si', kind: 'product', like: '/%/%', id: /^\/([\w.-]{1,60}\/[\w.-]{1,100})$/, isCoded: true },
  { site: 'tools.flisk.si', kind: 'listing', like: '%/listing/%', id: /^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?listing\/([\w.-]{1,100})$/i, isCoded: true },
  { site: 'cmd.flisk.si', kind: 'comparison', like: '/%', id: /^\/([a-z0-9-]{2,60})\/?$/, isCoded: true },
  { site: 'learn.flisk.si', kind: 'lesson', like: '/%/%', id: /^\/((?:courses|labs|paths|guides)\/[a-z0-9-]{1,80})\/?$/, isCoded: true },
];

/** The same 16 signs for the same thing, two 32-bit FNV-1a sums. flisk-sh/trends makes them from our catalogues (its scripts/code.ts). */
export function codeOf(site, id) {
  const sum = (h, text) => { for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
  const text = `${site}|${id.toLowerCase()}`;
  return sum(0x811c9dc5, text) + sum(0x9747b28c, text);
}

/** { site, kind, id } of a page that is a thing in a catalogue, or null. */
export function thingOf(site, path) {
  const shape = SHAPES.find((s) => s.site === site);
  const id = shape?.id.exec(String(path))?.[1];
  return id ? { site, kind: shape.kind, id: shape.isCoded ? codeOf(site, id) : id } : null;
}

/** rows: { site, path, v }, people for each page. A thing under two addresses takes the larger number: they can be the same people. */
export function publicThings(rows) {
  const things = new Map();
  for (const r of rows) {
    const t = thingOf(r.site, r.path), people = Math.floor(Number(r.v)) || 0;
    if (!t) continue;
    const key = `${t.site}|${t.id}`;
    if (people > (things.get(key)?.people ?? 0)) things.set(key, { ...t, people });
  }
  return [...things.values()].filter((t) => t.people >= MIN_PEOPLE).sort((a, b) => b.people - a.people || (a.id < b.id ? -1 : 1));
}

/** The same for each hour or day: rows { site, path, t, v }. `id` is '' for all things of a site together. */
export function publicTimes(rows, size) {
  const times = new Map();
  for (const r of rows) {
    const thing = r.path === '' ? { site: r.site, id: '' } : thingOf(r.site, r.path), people = Math.floor(Number(r.v)) || 0;
    const at = String(r.t).replace(' ', 'T').slice(0, size === 'HOUR' ? 13 : 10);
    if (!thing || people < MIN_PEOPLE || !/^\d{4}-\d\d-\d\d(T\d\d)?$/.test(at)) continue;
    const key = `${at}|${thing.site}|${thing.id}`;
    if (people > (times.get(key)?.people ?? 0)) times.set(key, { site: thing.site, id: thing.id, at, people });
  }
  return [...times.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : b.people - a.people || (a.id < b.id ? -1 : 1)));
}

// Videos somebody watched (the event `play` of videos.flisk.si, its ADR 0024). Anybody can open a video of PeerTube or the Internet
// Archive, so every id is a code: videos.flisk.si makes the same codes for the videos it lists and drops the rest.
const PLAYS = /^\/watch\/(vimeo|youtube|ccc|archive|peertube)\/(?:[^/]+\/)*([\w.-]{1,200})$/;
const PLAY_SITE = 'videos.flisk.si';

/** rows: { path, v }. [{ site, id, people }], from MIN_PEOPLE on. */
export function publicPlays(rows) {
  const plays = new Map();
  for (const r of rows) {
    const m = PLAYS.exec(String(r.path)), people = Math.floor(Number(r.v)) || 0;
    if (!m) continue;
    const id = codeOf(PLAY_SITE, `${m[1]}/${m[2]}`);
    // Two titles of one video can be the same people, so the larger number stands.
    if (people > (plays.get(id)?.people ?? 0)) plays.set(id, { site: PLAY_SITE, id, people });
  }
  return [...plays.values()].filter((p) => p.people >= MIN_PEOPLE).sort((a, b) => b.people - a.people || (a.id < b.id ? -1 : 1));
}
const playsFrom = `FROM ${DATASET} WHERE blob14 = 'event' AND blob15 = 'play' AND double2 = 1 AND timestamp >= NOW() - INTERVAL '${TREND_DAYS}' DAY AND ((index1 = '${PLAY_SITE}' AND blob1 LIKE '/watch/%'))`;

const NO_TOPICS = { items: [], byDay: [] };
const OURS = SHAPES.map((s) => `(index1 = '${s.site}' AND blob1 LIKE '${s.like}')`).join(' OR ');
const from = (days = TREND_DAYS) => `FROM ${DATASET} WHERE blob14 = '' AND double2 = 1 AND timestamp >= NOW() - INTERVAL '${days}' DAY AND (${OURS})`;
// Within one day the visitor code tells people apart, so nothing has to be estimated. The largest numbers first: the rest is under five.
const timesSql = (size, days, by) => `SELECT index1 AS site, ${by ? 'blob1 AS path, ' : ''}toStartOfInterval(timestamp, INTERVAL '1' ${size}) AS t, COUNT(DISTINCT blob8) AS v ${from(days)} GROUP BY site, ${by ? 'path, ' : ''}t ORDER BY v DESC LIMIT 2000`;

/** Seven reads for all sites together, kept for an hour. People who sent Do Not Track or Global Privacy Control have no mark (double2), so they are in no number. */
export async function trends(env, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default, now = Date.now() } = {}) {
  return cached(cache, `trends/6/${TREND_DAYS}`, 3600, async () => {
    const times = async (size, days) => publicTimes((await Promise.all([true, false].map((by) => sql(timesSql(size, days, by))))).flatMap((rows, i) => rows.map((r) => ({ ...r, path: i ? '' : r.path }))), size);
    const [pages, sites, byHour, byDay, topics, plays] = await Promise.all([
      sql(visitorsSql(from(), { site: 'index1', path: 'blob1' }, ' ORDER BY v DESC LIMIT 2000')), sql(visitorsSql(from(), { site: 'index1' })), times('HOUR', HOUR_DAYS), times('DAY', DAY_DAYS),
      // Topics have no hours and no total for a site. Without the database the rest of the list still goes out.
      env.DB ? publicTopics(env, { min: MIN_PEOPLE, days: TREND_DAYS, now }).catch(() => NO_TOPICS) : NO_TOPICS,
      sql(visitorsSql(playsFrom, { path: 'blob1' }, ' ORDER BY v DESC LIMIT 2000')),
    ]);
    const totals = SHAPES.map(({ site, kind }) => ({ site, kind, people: Math.floor(Number(sites.find((r) => r.site === site)?.v)) || 0 })).filter((t) => t.people >= MIN_PEOPLE);
    return { days: TREND_DAYS, min: MIN_PEOPLE, items: [...publicThings(pages), ...topics.items], totals, byHour, byDay: [...byDay, ...topics.byDay], plays: publicPlays(plays) };
  });
}
