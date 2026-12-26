// Topics from Search, Maps and Library for the public trends list (docs/adr/0015, flisk-sh/trends ADR 0007). The site itself turns
// a search, an opened place or an article into one of these words, or into nothing. What was typed, the name of the place and the
// title never come here. A topic is kept apart from the visits: no time, town, country, browser or page stands next to it.
import { CHECK_SITE } from './store-check.js';

const SUBJECTS = ['ai', 'animals', 'art', 'books', 'buildings', 'cars', 'city', 'computers', 'films', 'food', 'games', 'history', 'machines', 'maths', 'music', 'nature', 'plants', 'science', 'sea', 'space', 'sport', 'travel', 'weather'];
const PLACES = ['airport', 'beach', 'cafe', 'camping', 'charging', 'cinema', 'climbing', 'garden', 'hotel', 'library', 'market', 'mountain', 'museum', 'park', 'parking', 'playground', 'pool', 'restaurant', 'shop', 'sight', 'sports', 'station', 'supermarket', 'themepark', 'theatre', 'town', 'water', 'zoo'];
/** Which site may send which topics. Search and Library have the same list. */
export const TOPICS = new Map([['search.flisk.si', new Set(SUBJECTS)], ['library.flisk.si', new Set(SUBJECTS)], ['maps.flisk.si', new Set(PLACES)], [CHECK_SITE, new Set(['test'])]]);
const SITES = [...TOPICS.keys()].filter((s) => s !== CHECK_SITE);
const MOST = 5; // in one message; somebody who opens more places on one page is counted for the first five kinds
export const KEEP_DAYS = 90;
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

/** The topics of a message that this site may send. Anything else is dropped here and not looked at again. */
export function cleanTopics(site, sent) {
  const known = TOPICS.get(site);
  return known && Array.isArray(sent) ? [...new Set(sent.slice(0, 20).filter((t) => typeof t === 'string' && known.has(t)))].slice(0, MOST) : [];
}

/** Another code for each day, site and topic, so two topics of one person cannot be put together, and neither can two days. */
async function personCode(env, request, day, site, topic) {
  const ip = request.headers.get('cf-connecting-ip') || '', ua = request.headers.get('user-agent') || '';
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.HASH_SECRET || ''}|topic|${day}|${site}|${topic}|${ip}|${ua}`)));
  return Array.from(sum.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** When a day is over its codes go, and only a count stays, from `min` people on. */
export const closeDays = (env, min, now = Date.now()) => env.DB.batch([
  env.DB.prepare('INSERT OR IGNORE INTO topic_days (day, site, topic, people) SELECT day, site, topic, COUNT(*) FROM topic_people WHERE day < ? GROUP BY day, site, topic HAVING COUNT(*) >= ?').bind(dayOf(now), min),
  env.DB.prepare('DELETE FROM topic_people WHERE day < ?').bind(dayOf(now)),
  env.DB.prepare('DELETE FROM topic_days WHERE day < ?').bind(dayOf(now - KEEP_DAYS * 864e5)),
]);

/** Stores the topics of one message. The caller has left out robots, owners, and people who sent Do Not Track or Global Privacy Control. */
export async function recordTopics(env, request, site, topics, now = Date.now()) {
  const day = dayOf(now), codes = await Promise.all(topics.map((t) => personCode(env, request, day, site, t)));
  if (topics.length) await env.DB.batch(topics.map((t, i) => env.DB.prepare('INSERT OR IGNORE INTO topic_people (day, site, topic, person) VALUES (?, ?, ?, ?)').bind(day, site, t, codes[i])));
  return topics.length;
}

/**
 * For the public list: { items, byDay }. The number of a topic is that of its busiest day of the last `days`, because the codes of
 * two days cannot be compared: adding them up could count one person five times. This is never too high.
 */
export async function publicTopics(env, { min, days, now = Date.now() }) {
  await closeDays(env, min, now);
  const { results } = await env.DB.prepare('SELECT day, site, topic, people FROM topic_days UNION ALL SELECT day, site, topic, COUNT(*) AS people FROM topic_people WHERE day = ? GROUP BY day, site, topic HAVING COUNT(*) >= ? ORDER BY day, site, topic').bind(dayOf(now), min).all();
  const byDay = (results || []).filter((r) => SITES.includes(r.site) && TOPICS.get(r.site).has(r.topic) && r.people >= min).map((r) => ({ site: r.site, id: r.topic, at: r.day, people: r.people }));
  const best = new Map(), since = dayOf(now - (days - 1) * 864e5);
  for (const r of byDay) if (r.at >= since && r.people > (best.get(`${r.site}|${r.id}`)?.people ?? 0)) best.set(`${r.site}|${r.id}`, { site: r.site, kind: 'topic', id: r.id, people: r.people });
  return { items: [...best.values()].sort((a, b) => b.people - a.people || (a.site + a.id < b.site + b.id ? -1 : 1)), byDay: byDay.filter((r) => r.at >= dayOf(now - 29 * 864e5)) };
}

/** For the check after a deploy (scripts/store-check.mjs): can a topic be stored, read and removed again? */
export async function topicCheck(env, request, now = Date.now()) {
  await recordTopics(env, request, CHECK_SITE, cleanTopics(CHECK_SITE, ['test', 'what somebody typed']), now);
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM topic_people WHERE site = ? AND day = ?').bind(CHECK_SITE, dayOf(now)).first();
  await env.DB.prepare('DELETE FROM topic_people WHERE site = ?').bind(CHECK_SITE).run();
  return Number(row?.n) === 1;
}
