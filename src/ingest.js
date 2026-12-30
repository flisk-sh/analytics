// The pageview beacon: one request in, one Analytics Engine data point out. Nothing else is stored.
// Click-map batches ({ e: 'clicks' }) and scroll depth ({ e: 'scroll' }) go to D1 instead (src/clicks.js).
// No cookie is set and no IP kept; the site owner's own sign-in cookie is only read, to leave the owner out. A visitor is a hash of (secret, day, site, ip, user agent) that changes every day.

export const BLOBS = ['path', 'source', 'channel', 'country', 'browser', 'os', 'device', 'visitor', 'sid', 'campaign', 'region', 'city', 'theme', 'kind', 'target', 'language', 'utm_source', 'utm_medium', 'network', 'referrer'];
// Analytics Engine takes at most 20 blobs. With one more it drops the whole visit (it did on December 26, 2026, for half a day),
// so a new field that is yes or no is a number: double1 is always 1, double2 is 1 when the visit may count for the public trends.
export const MOST_BLOBS = 20;
// New blobs only ever go at the END: old data points keep their column numbers (see PANELS in src/stats.js).

import { orgBlobs, orgVisit } from './org.js';
import { bump, cleanClicks, recordClicks, recordScroll, underClickCap } from './clicks.js';
import { cleanEvent } from './events.js';
import { auth, onList, siteOf } from './auth.js';
import { ownerMayCount, spend } from './limits.js';
import { isTeam, sideOf, teamCopy } from './teams.js';
import { isIgnored } from './ignore.js';
import { isProxyBrowser } from './stats.js';
import { CHECK_HEADER, CHECK_SITE, checkBody } from './store-check.js';
import { isKnown, NO_SOURCE, SAME_SITE } from './source.js';
import { cleanTopics, recordTopics, topicCheck } from './topics.js';

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|node-fetch|axios|go-http|java\/|monitor|uptime|pingdom|phantom|puppeteer|playwright/i;
export const isBot = (ua) => !ua || BOT.test(ua);
// Networks that only rent servers: AWS, Google Cloud, DigitalOcean, Hetzner, OVH, Linode, Vultr, Alibaba, Tencent, Huawei Cloud.
// People do not browse from them, apart from someone running their own VPN there.
const HOSTING_ASNS = new Set([14618, 16509, 396982, 14061, 24940, 16276, 63949, 20473, 45102, 45090, 132203, 136907]);
// A bot by what the request itself says. Every real browser sends a Mozilla/ user agent and an Accept-Language.
export const isBotRequest = (request) => {
  const ua = request.headers.get('user-agent') || '';
  return isBot(ua) || !ua.startsWith('Mozilla/') || !request.headers.get('accept-language') || HOSTING_ASNS.has(request.cf?.asn);
};

export function parseUa(ua = '') {
  const browser = /\bEdg(?:A|iOS)?\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux|X11/.test(ua) ? 'Linux' : 'Other';
  const device = /iPad|Tablet/.test(ua) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop';
  return { browser, os, device };
}

const SOCIAL = { 'x.com': 'X (Twitter)', 't.co': 'X (Twitter)', 'twitter.com': 'X (Twitter)', 'reddit.com': 'Reddit', 'old.reddit.com': 'Reddit', 'linkedin.com': 'LinkedIn', 'lnkd.in': 'LinkedIn', 'facebook.com': 'Facebook', 'youtube.com': 'YouTube', 'news.ycombinator.com': 'Hacker News', 'bsky.app': 'Bluesky', 'discord.com': 'Discord' };
// Sites and apps that only show Hacker News: their visitors are its readers.
const HN_READERS = new Set(['hn.algolia.com', 'hckrnews.com', 'darkhn.com', 'hn.nugo.cc', 'com.growse.android.io.github.hidroh.materialistic']);
const SEARCH = [/^(www\.)?google\./, /^(www\.)?bing\.com$/, /^duckduckgo\.com$/, /^(www\.)?ecosia\.org$/, /^search\.brave\.com$/, /^(www\.)?baidu\.com$/, /^yandex\./];

// "Direct / None" (nothing said), "Same site", a social site, a search engine, or any other referring host. A subdomain is the same
// site, unless `isOther` says it is a tracked site of its own: chat.flisk.si sends visitors to flisk.si (docs/adr/0019).
export function classifySource(referrer, siteHost, isOther = () => false) {
  let host = '';
  try { host = new URL(referrer).hostname.replace(/^www\./, ''); } catch { /* none */ }
  if (!host) return { ...NO_SOURCE };
  if (host === siteHost || (host.endsWith(`.${siteHost}`) && !isOther(host))) return { ...SAME_SITE };
  if (HN_READERS.has(host)) return { source: 'Hacker News', channel: 'Social' };
  if (SOCIAL[host]) return { source: SOCIAL[host], channel: 'Social' };
  if (host === 'github.com') return { source: 'GitHub', channel: 'Referral' };
  if (SEARCH.some((re) => re.test(host))) return { source: host.startsWith('google') || /^www\.google\./.test(host) ? 'Google' : host, channel: 'Organic Search' };
  return { source: host, channel: 'Referral' };
}

// A utm value (campaign, source, medium): lowercase, stops at the first ? or #, spaces become dashes, only [a-z0-9._-] stay, 60 characters.
export function cleanUtm(v) {
  const s = String(v ?? '').trim().split(/[?#]/)[0].toLowerCase().replace(/[\s+]+/g, '-').replace(/[^a-z0-9._-]/g, '');
  return s.slice(0, 60);
}
export const cleanCampaign = cleanUtm;

// utm_source values we know by name. The rest show as the cleaned value.
const UTM_SOURCES = {
  x: 'X (Twitter)', 'x.com': 'X (Twitter)', twitter: 'X (Twitter)', 'twitter.com': 'X (Twitter)', 't.co': 'X (Twitter)',
  reddit: 'Reddit', hn: 'Hacker News', hackernews: 'Hacker News', 'hacker-news': 'Hacker News', 'news.ycombinator.com': 'Hacker News',
  linkedin: 'LinkedIn', 'dev.to': 'dev.to', devto: 'dev.to', toolradar: 'Toolradar', producthunt: 'Product Hunt', 'product-hunt': 'Product Hunt',
  github: 'GitHub', facebook: 'Facebook', fb: 'Facebook', youtube: 'YouTube', bluesky: 'Bluesky', bsky: 'Bluesky', discord: 'Discord',
  telegram: 'Telegram', mastodon: 'Mastodon', google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', newsletter: 'Newsletter',
};
const SOCIAL_NAMES = new Set(['X (Twitter)', 'Reddit', 'Hacker News', 'LinkedIn', 'Facebook', 'YouTube', 'Bluesky', 'Discord', 'Telegram', 'Mastodon', 'Product Hunt', 'dev.to']);
// utm_medium values: the Channel shown. Unknown ones are shown capitalised as sent.
const UTM_MEDIA = {
  social: 'Social', 'social-media': 'Social', cta: 'CTA', email: 'Email', 'e-mail': 'Email', newsletter: 'Email',
  cpc: 'Paid', ppc: 'Paid', paid: 'Paid', paidsocial: 'Paid', 'paid-social': 'Paid', display: 'Paid', banner: 'Paid',
  referral: 'Referral', organic: 'Organic Search', affiliate: 'Referral',
};

// utm_source (if any) names the Source and utm_medium the Channel; with no utm_source the referrer decides (classifySource).
export function classifyVisit(b, siteHost, isOther) {
  const us = cleanUtm(b?.us), um = cleanUtm(b?.um);
  const ref = classifySource(b?.r, siteHost, isOther);
  if (!us) return { ...ref, us: '', um };
  const source = UTM_SOURCES[us] || us;
  const channel = UTM_MEDIA[um] || (um ? um[0].toUpperCase() + um.slice(1) : SOCIAL_NAMES.has(source) ? 'Social' : isKnown(ref.channel) ? ref.channel : 'Referral');
  return { source, channel, us, um };
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function visitorHash(env, site, ip, ua, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.HASH_SECRET || ''}|${day}|${site}|${ip}|${ua}`));
  return hex(buf).slice(0, 16);
}

const names = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export const countryName = (code) => { try { return (code && names?.of(code)) || ''; } catch { return ''; } };

const clip = (v, n = 120) => String(v ?? '').slice(0, n);
// The network the request came from, such as "AS24940 Hetzner Online GmbH": it tells rented servers and proxies from home connections.
export const networkName = (cf = {}) => (cf.asn ? clip(`AS${cf.asn} ${cf.asOrganization || ''}`.trim(), 80) : '');
// The page on another site that sent the visitor: host and path only, no query, no hash. Empty for the site's own pages.
export function referrerPage(referrer, siteHost, isOther) {
  return isKnown(classifySource(referrer, siteHost, isOther).channel) ? cleanLink(referrer) : '';
}
// A theme id such as ivory or cool-glow: lowercase letters, digits and dashes, 32 characters at most. Anything else is dropped.
export const cleanTheme = (t) => { const s = String(t ?? '').trim().toLowerCase(); return /^[a-z0-9-]{1,32}$/.test(s) ? s : ''; };
// An outbound or download link: host and path only, no query, no hash. Anything that is not http(s) is dropped.
export function cleanLink(l) {
  if (/^(javascript|mailto|tel|sms|data|file|ftp|blob):/i.test(String(l ?? '').trim())) return '';
  try { const u = new URL(String(l ?? '').includes('://') ? String(l) : `https://${l}`); return /^https?:$/.test(u.protocol) && u.host ? clip(u.host + u.pathname.replace(/\/$/, ''), 120) : ''; } catch { return ''; }
}
// The visitor's browser language from Accept-Language: the primary subtag of the first tag only ("nl-NL,en;q=0.8" -> "nl").
// No region, no list of preferences, nothing that tells one visitor from another.
export function primaryLanguage(header) {
  const m = /^\s*([a-z]{2,3})(?:[-_][a-z0-9]+)*\s*(?:[;,]|$)/i.exec(String(header ?? ''));
  return m ? m[1].toLowerCase() : '';
}
const cleanPath = (p) => { const s = clip(p, 200); return s.startsWith('/') ? s.split('?')[0].split('#')[0] || '/' : '/'; };

// Registered domains with their owners, read from D1 at most once a minute per isolate. A beacon for any other domain is dropped.
// D1 bills each row that is read, so a list that has the site is used for ten minutes: only a site it does not have asks again
// after one. A new site counts within a minute, and a removed one stops within ten.
let sitesAt = 0;
let sitesSet = new Set();
let siteOwners = new Map();
export function resetSitesCache() { sitesAt = 0; sitesSet = new Set(); siteOwners = new Map(); resetMarksCache(); }
export async function knownSites(env, now = Date.now(), site = '') {
  if (sitesAt && now - sitesAt < (sitesSet.has(site) ? 600_000 : 60_000)) return sitesSet;
  try {
    const { results } = await env.DB.prepare('SELECT domain, owner FROM sites').all();
    sitesSet = new Set((results || []).map((r) => r.domain));
    siteOwners = new Map((results || []).map((r) => [r.domain, r.owner]));
    sitesAt = now;
  } catch { /* keep the last list */ }
  return sitesSet;
}

// A site's owner is not a visitor. On a *.flisk.si site the browser sends the owner's analytics sign-in cookie with
// the beacon (same site, SameSite=Lax). Elsewhere (flisk.sh) it does not, so each signed-in dashboard page records a
// mark for the day in D1 (owner_marks): a keyed hash of the IP and browser, never the IP itself. D1, not the Cache API:
// the beacon also runs on flisk.sh's own zone, and the Cache API is per zone. Each isolate reads the day's marks at most
// once a minute, so a beacon costs no extra read.
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);
async function ownKey(env, request, now) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ua = request.headers.get('user-agent') || '';
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.HASH_SECRET || ''}|own|${dayOf(now)}|${ip}|${ua}`))).slice(0, 32);
}
let marksAt = 0;
let marksDay = '';
let marks = new Map();
export function resetMarksCache() { marksAt = 0; marksDay = ''; marks = new Map(); }
async function todaysMarks(env, now) {
  const day = dayOf(now);
  if (marksDay === day && now - marksAt < 60_000) return marks;
  try {
    const { results } = await env.DB.prepare('SELECT key, owner FROM owner_marks WHERE day = ?').bind(day).all();
    marks = new Map((results || []).map((r) => [r.key, r.owner]));
    marksDay = day;
    marksAt = now;
  } catch { /* no table yet: keep the last marks */ }
  return marks;
}
const MARKS_PER_PERSON = 20;
export async function markOwner(env, request, login, now = Date.now()) {
  if (!login) return;
  const key = await ownKey(env, request, now);
  const today = await todaysMarks(env, now);
  if (today.get(key) === login) return; // already marked today: no write
  // A script that changes its browser name on every page would fill the list that each beacon looks in.
  if (!onList(env, login) && [...today.values()].filter((o) => o === login).length >= MARKS_PER_PERSON) return;
  const day = dayOf(now);
  try {
    await env.DB.prepare('INSERT OR IGNORE INTO owner_marks (day, key, owner) VALUES (?, ?, ?)').bind(day, key, login).run();
    await env.DB.prepare('DELETE FROM owner_marks WHERE day < ?').bind(dayOf(now - 86400_000)).run();
    marks.set(key, login);
  } catch { /* no table yet */ }
}
export async function isOwnVisit(env, request, site, now = Date.now()) {
  const owner = siteOwners.get(site);
  if (!owner) return false;
  // Signed in as somebody else: not the owner, also when both share one address and kind of browser, as in a classroom.
  const signedIn = (await auth.read(request, siteOf(env, request), now))?.login;
  // A team's site: each of its members is an owner here.
  const members = isTeam(owner) ? (await teamCopy(env, now)).get(owner)?.members : null;
  const isOwner = (login) => (members ? members.has(login) : login === owner);
  if (signedIn) return isOwner(signedIn);
  return isOwner((await todaysMarks(env, now)).get(await ownKey(env, request, now)));
}

// An approximate daily cap per data centre, kept in the free Cache API: a read and a write, no billed storage.
export async function underCap(env, now = Date.now(), cache = globalThis.caches?.default) {
  return spend('', Number(env.DAILY_CAP) || 30000, 1, now, cache);
}

export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
const done = () => new Response(null, { status: 204, headers: CORS });

// The site that the beacon was sent from, or '' when the browser did not say.
const originHostOf = (request) => { try { return new URL(request.headers.get('origin') || '').hostname.replace(/^www\./, ''); } catch { return ''; } };

export async function handleBeacon(request, env, now = Date.now()) {
  if (request.method === 'OPTIONS') return done();
  if (request.headers.has(CHECK_HEADER)) return storeCheck(request, env, now);
  if (isBotRequest(request) || isIgnored(request)) return done();
  let b;
  try { b = JSON.parse(await request.text()); } catch { return done(); }
  const site = clip(b?.d, 100).toLowerCase().replace(/^www\./, '');
  if (!site || !(await knownSites(env, now, site)).has(site)) return done();
  const originHost = originHostOf(request);
  if (originHost && originHost !== site && !originHost.endsWith(`.${site}`)) return done();
  if (await isOwnVisit(env, request, site, now)) return done();
  // Click-map batches: D1 with its own daily cap, not Analytics Engine. Do Not Track and Global Privacy Control are honoured here too.
  // Scroll depth ({ e: 'scroll' }) goes to D1 the same way, under the same cap.
  if (b.e === 'clicks' || b.e === 'scroll') {
    // D1 keeps no network, so a scraper on a rented address is left out here and not when the numbers are read (docs/adr/0036).
    if (isProxyBrowser({ ...parseUa(request.headers.get('user-agent') || ''), network: networkName(request.cf) })) return done();
    if (request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return done();
    if (!(await ownerMayCount(env, siteOwners.get(site), 'clicks', b.e === 'clicks' ? cleanClicks(b).length : 1, now))) return done();
    await (b.e === 'clicks' ? recordClicks : recordScroll)(env, site, b, now).catch(() => 0);
    if (b.e === 'scroll') await topicsOf(env, request, site, b, now).catch((e) => console.error('topics not stored:', e?.message || e));
    return done();
  }
  // The owner's own daily limit first, so what it refuses does not use up the cap that all sites share.
  if (!(await ownerMayCount(env, siteOwners.get(site), 'events', 1, now)) || !(await underCap(env, now))) return done();
  await record(request, env, site, b, now);
  return done();
}

// The topics that Search, Maps and Library put in the scroll message (src/topics.js), under the same daily cap as clicks.
async function topicsOf(env, request, site, b, now) {
  const topics = cleanTopics(site, b.k), day = dayOf(now);
  if (!topics.length || !(await underClickCap(env, day, topics.length, now))) return;
  await recordTopics(env, request, site, topics, now);
  await bump(env, day, topics.length).run();
}

// The test record of a deploy (src/store-check.js). It skips what refuses robots, unknown sites and too many visits, and nothing
// else: from here on it is a visit like any other. The answer names the version that wrote it, so the deploy knows it was the new one.
async function storeCheck(request, env, now) {
  const body = await checkBody(request, env.CF_API_TOKEN, now);
  if (body === null) return new Response(null, { status: 401 });
  await record(request, env, CHECK_SITE, JSON.parse(body), now);
  const topics = await topicCheck(env, request, now).catch(() => false);
  return Response.json({ version: env.CF_VERSION_METADATA?.id ?? '', topics }, { headers: { 'cache-control': 'no-store' } });
}

// Writes one visit, click or event.
async function record(request, env, site, b, now) {
  const ua = request.headers.get('user-agent') || '';
  const click = b.e === 'click';
  const target = click ? cleanLink(b.l) : '';
  if (click && !target) return;
  const event = b.e === 'event';
  const name = event ? cleanEvent(b.n) : '';
  if (event && !name) return;
  // Only the same owner's sites: anybody can add a subdomain that nobody claimed, and that must not change somebody else's numbers.
  // A page can also count for the site above it, and then its own address is no other site.
  const here = originHostOf(request);
  const side = sideOf(env, isTeam(siteOwners.get(site)) || [...siteOwners.values()].some(isTeam) ? await teamCopy(env, now) : new Map());
  const sameSide = (a, b) => siteOwners.has(a) && side(siteOwners.get(a)) === side(siteOwners.get(b));
  const isOther = (host) => host !== here && sameSide(host, site);
  const { source, channel, us, um } = classifyVisit(b, site, isOther);
  const { browser, os, device } = parseUa(ua);
  const cf = request.cf || {};
  const ip = request.headers.get('cf-connecting-ip') || '';
  // Only a page view of somebody who did not ask to be left alone may count for the public trends (docs/adr/0013).
  const mayTrend = !click && (!event || name === 'play') && request.headers.get('dnt') !== '1' && request.headers.get('sec-gpc') !== '1';
  const blobs = [cleanPath(b.p), clip(source), channel, countryName(cf.country), browser, os, device, await visitorHash(env, site, ip, ua, new Date(now)), clip(b.s, 24), cleanCampaign(b.u), clip(cf.region, 60), clip(cf.city, 60), cleanTheme(b.t), click ? 'click' : event ? 'event' : '', event ? name : target, click || event ? '' : primaryLanguage(request.headers.get('accept-language')), us, um, networkName(cf), click || event ? '' : referrerPage(b.r, site, isOther)];
  const doubles = [1, mayTrend ? 1 : 0];
  env.EVENTS.writeDataPoint({ indexes: [site], blobs, doubles });
  // A visit that came through a link on a GitHub org page, and an event later in that visit (h.js sends the page as `om`, the link as `o`).
  const org = click ? null : event ? orgVisit(cleanUtm(b.om), cleanUtm(b.o)) : orgVisit(um, cleanUtm(b.u));
  if (org && sameSide(org.site, site)) {
    env.EVENTS.writeDataPoint({ indexes: [org.site], blobs: orgBlobs(blobs, { site, link: org.link, visitor: await visitorHash(env, org.site, ip, ua, new Date(now)) }), doubles: [1] });
  }
}
