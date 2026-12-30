// What one person may use, and what all people off the list may use together (docs/adr/0006-sign-in-is-open-with-limits.md).
// Flisk's own people (ALLOWED_LOGINS) have no personal limits. Every number can be changed in wrangler.toml; "0" is a real limit.
// The daily counts are approximate: they live in the free Cache API, one count per data centre. Two requests at the same moment
// can count as one there, so each isolate also remembers the totals that it wrote.
import { listedOwner, listedReader } from './teams.js';

const DEFAULTS = {
  PERSON_SITES: 3,
  PERSON_DOMAINS: 10,
  PERSON_KEYS: 5,
  PERSON_EVENTS_PER_DAY: 1000,
  PERSON_CLICKS_PER_DAY: 500,
  PERSON_READS_PER_DAY: 500,
  OPEN_READS_PER_DAY: 7000,
};
export function limit(env, name) {
  const n = env[name] === undefined || env[name] === '' ? NaN : Number(env[name]);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULTS[name];
}

export const fmt = (n) => n.toLocaleString('en-US');
export const RESETS = 'The count starts again at 00:00 UTC.';

const keyOf = (name, now) => new Request(`https://cap.invalid/${new Date(now).toISOString().slice(0, 10)}${name ? `/${name}` : ''}`);
const cacheOf = () => globalThis.caches?.default;

// The totals of this isolate for one day, per cache.
const totals = new WeakMap();
function totalsOf(cache, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (totals.get(cache)?.day !== day) totals.set(cache, { day, m: new Map() });
  return totals.get(cache).m;
}

// Nothing may be awaited between reading the isolate's total and writing it, or two requests get the same one.
async function used(name, now, cache) {
  if (!cache) return 0;
  // Cloudflare allows a request only so many calls. Without the cache, the total of the isolate still counts.
  const stored = Number(await cache.match(keyOf(name, now)).then((r) => r?.text()).catch(() => 0)) || 0;
  return Math.max(stored, totalsOf(cache, now).get(name) ?? 0);
}

// Adds n to today's count of `name` when it still fits under the cap, and says whether it did.
export async function spend(name, cap, n = 1, now = Date.now(), cache = cacheOf()) {
  if (!cache) return true;
  const stored = await used(name, now, cache), mine = totalsOf(cache, now);
  const total = Math.max(stored, mine.get(name) ?? 0) + n;
  if (total > cap) return false;
  mine.set(name, total);
  await cache.put(keyOf(name, now), new Response(String(total), { headers: { 'cache-control': 'max-age=86400' } })).catch(() => {});
  return true;
}

const who = (login) => encodeURIComponent(String(login).toLowerCase());

// One counted beacon (kind "events") or n clicks and scrolls (kind "clicks") on a site of this owner.
const PER_DAY = { events: 'PERSON_EVENTS_PER_DAY', clicks: 'PERSON_CLICKS_PER_DAY' };
export async function ownerMayCount(env, owner, kind, n = 1, now = Date.now()) {
  return (await listedOwner(env, owner, now)) || spend(`${kind}/${who(owner)}`, limit(env, PER_DAY[kind]), n, now);
}

// Reads of the numbers. One read is one query that no cache answered: src/stats.js, src/clicks.js and src/heatmap.js report each
// one to env.onRead, and `handle` adds them up when the request is done.
// D1 also counts every row that a query goes over, 5 million a day for all Flisk services: each 500 of them are one more read.
// D1 says how many in `meta`. That is more than the rows that match: older ones and other pages too. `least` is for a D1 without it.
export const rowReads = (answers, least = 0) => Math.floor(Math.max(least, answers.reduce((n, a) => n + (Number(a?.meta?.rows_read) || 0), 0)) / 500);

export class LimitError extends Error {}

export async function checkReads(env, login, now = Date.now()) {
  if (await listedReader(env, login, now)) return;
  const cap = limit(env, 'PERSON_READS_PER_DAY');
  if ((await used(`reads/${who(login)}`, now, cacheOf())) >= cap) {
    throw new LimitError(`You reached the daily limit of ${fmt(cap)} reads of your numbers. ${RESETS} Your visitors are still counted.`);
  }
  if ((await used('reads', now, cacheOf())) >= limit(env, 'OPEN_READS_PER_DAY')) {
    throw new LimitError(`Flisk Analytics reached its daily limit for showing numbers. ${RESETS} Your visitors are still counted.`);
  }
}

export async function addReads(env, login, n, now = Date.now()) {
  if (!n || !login || (await listedReader(env, login, now))) return;
  await spend(`reads/${who(login)}`, Infinity, n, now);
  await spend('reads', Infinity, n, now);
}
