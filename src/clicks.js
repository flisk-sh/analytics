// Click map: where people click on each page, and what they click. Same rows and answer as grow.flisk.si.
// Anonymous: no IP, no visitor hash, no session id. A field is stored by its kind, never its text.
// On a site whose buttons carry what people typed (chat's history lists chats by their first words), no control label is
// stored at all: only the place, and the tag name of a click on nothing.
// D1 free plan: 100,000 rows written a day, shared with the rest of the account. Each click writes one row
// and one index entry, so CLICKS_PER_DAY (default 20,000) keeps clicks well under half of that.

import { cleanEvent } from './events.js';
import { rowReads } from './limits.js';

const DAY_MS = 864e5;
const PRIVATE_LABELS = new Set(['chat.flisk.si']);
const label = (c) => (c.k === 'dead' && /^[a-z][a-z0-9-]{0,15}$/.test(c.t) ? c.t : '');
export const DEVS = new Set(['mobile', 'desktop']);
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
// A page path: no query, no hash. Anything that does not start with / is the home page.
export const cleanPage = (p) => { const s = str(p, 200); return s.startsWith('/') ? s.split('?')[0].split('#')[0] || '/' : '/'; };

// One batch from a.js: { e: 'clicks', d, p, v: 'mobile'|'desktop', c: [{ x: 0..1, y: px, k: 'ctl'|'dead', t, h, w, g, s, a, n, i }] }.
// h is the page height and w the viewport width in px, g the tag, s the nearest id (the section), a the link target,
// n the data-cta name and i the first words of plain text clicked. An older a.js sends only x, y, k and t.
// Returns the rows to write, or [] when the batch is not usable.
export function cleanClicks(b) {
  const dev = str(b?.v, 10);
  if (!DEVS.has(dev) || !Array.isArray(b?.c)) return [];
  const page = cleanPage(b?.p);
  return b.c.slice(0, 30)
    .map((c) => ({
      x: Math.round(Number(c?.x) * 100), y: Math.round(Number(c?.y)), k: c?.k === 'ctl' ? 'ctl' : 'dead', t: c?.k === 'ctl' ? str(c?.t, 60) : str(c?.t, 60).toLowerCase(),
      h: px(c?.h, 100000), w: px(c?.w, 10000), g: cleanTag(c?.g), s: cleanId(c?.s), a: String(c?.a ?? '').slice(0, 300), n: cleanEvent(c?.n), i: str(c?.i, 200).replace(/\s+/g, ' ').slice(0, 60),
    }))
    .filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y) && c.x >= 0 && c.x <= 100 && c.y >= 0 && c.y < 100000)
    .map((c) => ({ page, dev, ...c }));
}

// The extra fields, each checked against a narrow pattern; anything else is stored as '' or 0.
const px = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n < max ? n : 0; };
export const cleanTag = (v) => { const s = String(v ?? '').toLowerCase(); return /^[a-z][a-z0-9-]{0,31}$/.test(s) ? s : ''; };
export const cleanId = (v) => { const s = String(v ?? ''); return /^[A-Za-z][\w:.-]{0,59}$/.test(s) ? s : ''; };
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A link target. a.js sends host, path and #anchor (never the query). A link on the site itself is stored as its path and
// anchor (/docs/#install); a link elsewhere as host and path (github.com/flisk-sh/flisk-cli).
export function cleanHref(v, site = '') {
  let s = String(v ?? '').trim().split('?')[0];
  const own = site && new RegExp(`^(www\\.)?${escRe(site)}(?=/|#|$)`, 'i').exec(s);
  if (own) s = s.slice(own[0].length) || '/';
  if (s.startsWith('#')) s = `/${s}`;
  if (s.startsWith('/')) return /^\/[\w\-./~%#:@!$&'()*+,;=]{0,119}$/.test(s) ? s : '';
  s = s.split('#')[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/[\w\-./~%]*)?$/i.test(s) ? s.slice(0, 120) : '';
}

const INSERT = 'INSERT INTO clicks (site, day, page, dev, x, y, kind, target, ph, vw, tag, sec, href, cta, txt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
const INSERT_OLD = 'INSERT INTO clicks (site, day, page, dev, x, y, kind, target) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
export const bump = (env, day, n) => env.DB.prepare('INSERT INTO click_days (day, n) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET n = n + ?').bind(day, n, n);
const today = (now) => new Date(now).toISOString().slice(0, 10);

// Clicks, scroll counts and their daily totals are deleted once they are more than KEEP_DAYS old, as PRIVACY.md says.
// Runs with the first click or scroll of each UTC day, so it needs no cron trigger (the account has few).
// Rows are written in day order, so the old ones are the first by rowid: only CLICKS_PER_DAY rows are read, never the whole
// table. That is the most that one day can add, so a sweep a day keeps up. Later sweeps finish what one leaves.
export const KEEP_DAYS = 90;
const REMOVED_A_DAY = 5000;
const sweepRows = (env) => Number(env.CLICKS_PER_DAY) || 20000;
export async function dropOldClicks(env, now = Date.now(), rows = sweepRows(env)) {
  const before = today(now - KEEP_DAYS * DAY_MS);
  const old = (table) => env.DB.prepare(`DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM (SELECT rowid, day FROM ${table} ORDER BY rowid LIMIT ?) WHERE day < ?)`).bind(rows, before);
  // What is left of removed sites (src/sites.js), a part each day, and the domains whose time is over.
  const removed = (table) => env.DB.prepare(`DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE site IN (SELECT domain FROM removed_sites WHERE domain NOT IN (SELECT domain FROM sites)) LIMIT ?)`).bind(REMOVED_A_DAY);
  await env.DB.batch([
    old('clicks'), old('scrolls'), env.DB.prepare('DELETE FROM click_days WHERE day < ?').bind(before),
    removed('clicks'), removed('scrolls'), env.DB.prepare('DELETE FROM removed_sites WHERE removed < ?').bind(now - 100 * DAY_MS),
  ]);
}

export async function underClickCap(env, day, n, now) {
  const cap = Number(env.CLICKS_PER_DAY) || 20000;
  const row = await env.DB.prepare('SELECT n FROM click_days WHERE day = ?').bind(day).first();
  // A failed sweep never loses the click; the next day tries again.
  if (!row) await dropOldClicks(env, now).catch((e) => console.error('old clicks not deleted:', e?.message || e));
  return (row?.n || 0) + n <= cap;
}

// On a private site only the place, the kind, the tag and the page height stay: no text, no ids, no link targets.
const privateRow = (c) => ({ ...c, t: label(c), s: '', a: '', n: '', i: '' });

// Writes one batch for a site that the caller already checked. Past the daily cap nothing is written.
// Until migrations/0001_heatmap.sql has run, the new columns do not exist: the old columns are written instead.
export async function recordClicks(env, site, b, now = Date.now()) {
  const list = cleanClicks(b).map((c) => ({ ...c, a: cleanHref(c.a, site) })).map((c) => (PRIVATE_LABELS.has(site) ? privateRow(c) : c));
  if (!list.length) return 0;
  const day = today(now);
  if (!(await underClickCap(env, day, list.length, now))) return 0;
  try {
    await env.DB.batch([bump(env, day, list.length), ...list.map((c) => env.DB.prepare(INSERT).bind(site, day, c.page, c.dev, c.x, c.y, c.k, c.t, c.h, c.w, c.g, c.s, c.a, c.n, c.i))]);
  } catch {
    await env.DB.batch([bump(env, day, list.length), ...list.map((c) => env.DB.prepare(INSERT_OLD).bind(site, day, c.page, c.dev, c.x, c.y, c.k, c.t))]);
  }
  return list.length;
}

// Scroll depth from a.js: { e: 'scroll', p, v, m, f }. m is the share of the page height the view reached (over 1 on a page
// shorter than the window, so it is capped at 1). Kept as counts per tenth of the page (0, 10, .. 100), per page, device and
// day: no visitor id, and the rows stay few. A view is sent again only when it got deeper after the tab was hidden and shown
// again; then f is the share it sent before, and the view moves from that tenth to the new one instead of counting twice.
// Shares the CLICKS_PER_DAY cap.
const tenth = (v) => Math.floor(Math.min(1, v) * 10 + 1e-9) * 10;
export async function recordScroll(env, site, b, now = Date.now()) {
  const dev = str(b?.v, 10), m = typeof b?.m === 'number' ? b.m : NaN, f = typeof b?.f === 'number' ? b.f : NaN;
  if (!DEVS.has(dev) || !Number.isFinite(m) || m < 0) return 0;
  const page = cleanPage(b?.p), depth = tenth(m), day = today(now);
  const from = Number.isFinite(f) && f >= 0 ? tenth(f) : -1;
  if (from >= depth) return 0;
  if (!(await underClickCap(env, day, 1, now))) return 0;
  const key = [site, day, page, dev];
  await env.DB.batch([
    bump(env, day, 1),
    ...(from >= 0 ? [env.DB.prepare('UPDATE scrolls SET n = n - 1 WHERE site = ? AND day = ? AND page = ? AND dev = ? AND depth = ? AND n > 0').bind(...key, from)] : []),
    env.DB.prepare('INSERT INTO scrolls (site, day, page, dev, depth, n) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT(site, day, page, dev, depth) DO UPDATE SET n = n + 1').bind(...key, depth),
  ]);
  return 1;
}

// All and dead clicks per device on one page, for the insights. Uses the (site, page, dev, day) index.
// Rows labelled flisk-bar or flisk-footer are clicks inside a shadow root that an older a.js could not see into: not counted.
export async function deadByDevice(env, site, page, since, until) {
  const r = await env.DB.prepare(`SELECT dev, COUNT(*) AS n, SUM(kind = 'dead') AS dead FROM clicks WHERE site = ? AND page = ? AND dev IN ('mobile', 'desktop') AND day >= ? AND day <= ? AND target NOT IN ('flisk-bar', 'flisk-footer') GROUP BY dev`).bind(site, cleanPage(page), since, until).all();
  env.onRead?.(rowReads([r], (r.results || []).reduce((n, x) => n + (Number(x.n) || 0), 0)));
  return (r.results || []).map((x) => ({ dev: x.dev, n: Number(x.n) || 0, dead: Number(x.dead) || 0 }));
}

// GET /api/clicks?site&page&dev&days, in Grow's shape: { page, dev, since, clicks, dead, targets, cells }.
// Cells are 5% of the page width by 50 px of height.
export async function clickMap(env, site, params, now = Date.now()) {
  env.onRead?.(3); // three queries, and nothing here is cached (src/limits.js)
  const page = cleanPage(params.get('page') || '/');
  const dev = DEVS.has(params.get('dev')) ? params.get('dev') : 'mobile';
  const days = Math.min(30, Math.max(1, Math.floor(Number(params.get('days'))) || 7));
  const since = new Date(now - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  const answers = [];
  const q = (sql) => env.DB.prepare(sql).bind(site, page, dev, since).all().then((r) => { answers.push(r); return r.results || []; });
  const where = 'FROM clicks WHERE site = ? AND page = ? AND dev = ? AND day >= ?';
  const [targets, cells, total] = await Promise.all([
    q(`SELECT target, kind, COUNT(*) AS n ${where} GROUP BY target, kind ORDER BY n DESC LIMIT 40`),
    q(`SELECT x / 5 AS cx, y / 50 AS cy, COUNT(*) AS n ${where} GROUP BY cx, cy`),
    q(`SELECT COUNT(*) AS n, SUM(kind = 'dead') AS dead ${where}`),
  ]);
  env.onRead?.(rowReads(answers, 3 * (total[0]?.n || 0)));
  return {
    page, dev, since,
    clicks: total[0]?.n || 0,
    dead: total[0]?.dead || 0,
    targets: targets.map((t) => ({ target: t.target, kind: t.kind, n: t.n })),
    cells: cells.map((c) => ({ x: c.cx * 5, y: c.cy * 50, n: c.n })),
  };
}
