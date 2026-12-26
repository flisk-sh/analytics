// The public list for trends.flisk.si: how many people opened a thing that one of our own catalogues lists (docs/adr/0013).
// It holds only a site, the thing's public id and a number of people from MIN_PEOPLE on. A page that can hold what a person
// typed is never read: only these two exact shapes are.
import { cached, DATASET, runSql, visitorsSql } from './stats.js';

export const MIN_PEOPLE = 5; // never lower (flisk-sh/trends ADR 0001); a test holds it
export const TREND_DAYS = 7;
const SHAPES = [
  { site: 'games.flisk.si', kind: 'play', like: '/play/%', id: /^\/play\/([a-z0-9][a-z0-9-]{0,99})$/ },
  // Our own films. A video from another source can be anything that somebody searched for.
  { site: 'videos.flisk.si', kind: 'watch', like: '/watch/vimeo/%', id: /^\/watch\/vimeo\/(?:[^/]+\/)?(\d{1,15})$/ },
];

/** { site, kind, id } of a page that is a thing in a catalogue, or null. */
export function thingOf(site, path) {
  const shape = SHAPES.find((s) => s.site === site);
  const id = shape?.id.exec(String(path))?.[1];
  return id ? { site, kind: shape.kind, id } : null;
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

const from = (s) => `FROM ${DATASET} WHERE index1 = '${s.site}' AND blob14 = '' AND blob21 = '1' AND blob1 LIKE '${s.like}' AND timestamp >= NOW() - INTERVAL '${TREND_DAYS}' DAY`;

/** Two reads for each site, kept for an hour. People who sent Do Not Track or Global Privacy Control have no blob21, so they are in no number. */
export async function trends(env, { sql = (q) => runSql(env, q), cache = globalThis.caches?.default } = {}) {
  return cached(cache, `trends/${TREND_DAYS}`, 3600, async () => {
    const parts = await Promise.all(SHAPES.map(async (s) => {
      const [pages, all] = await Promise.all([sql(visitorsSql(from(s), { path: 'blob1' })), sql(visitorsSql(from(s)))]);
      return { items: pages.map((r) => ({ ...r, site: s.site })), total: { site: s.site, kind: s.kind, people: Math.floor(Number(all[0]?.v)) || 0 } };
    }));
    return { days: TREND_DAYS, min: MIN_PEOPLE, items: publicThings(parts.flatMap((p) => p.items)), totals: parts.map((p) => p.total).filter((t) => t.people >= MIN_PEOPLE) };
  });
}
