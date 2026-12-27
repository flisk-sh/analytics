// Visitors who may be stuck: one visitor's pageviews, link clicks and events put back in order, with the signs of
// trouble named. Pure, so it is the same for the dashboard, GET /api/stuck and the MCP tool stuck_visitors.
// A visitor is the daily hash (ingest.js), so two tabs are one visitor and tomorrow is a new one.
export const SAME_PAGE = 4;
// Only opens this close together count: a page reloaded every hour is a script or an open tab, not trouble.
export const SAME_PAGE_MINUTES = 15;
export const SAME_EVENT = 3;
export const MANY_PAGES = 12;
// Shorter than this is a script or a double click, unless the visitor said they are stuck.
export const MIN_SECONDS = 60;
export const MAX_STEPS = 60;
export const MAX_JOURNEYS = 20;
import { cleanSteps, isHome } from './issues.js';
import { isKnown, sourceOf } from './source.js';
const HELP_PAGE = /\/(faq|troubleshooting)(\/|$)/;
const HELP_LINK = /^(chat\.flisk\.si|github\.com\/[^/]+\/[^/]+\/(issues|discussions))/;

const ms = (t) => Date.parse(`${String(t).slice(0, 19).replace(' ', 'T')}Z`);
const count = (list) => list.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
const top = (map) => [...map].sort((a, b) => b[1] - a[1]);

// The most opens of one page inside SAME_PAGE_MINUTES. An open right after a link click is left out: that is a visitor
// coming back to a list to pick the next thing. steps are in time order.
function samePage(steps) {
  const opens = new Map();
  steps.forEach((s, i) => {
    // The home page is where people come back to, and where some sites search.
    if (s.kind !== 'pageview' || isHome(s.path) || steps[i - 1]?.kind === 'click') return;
    (opens.get(s.path) || opens.set(s.path, []).get(s.path)).push(ms(s.t));
  });
  let best = { path: '', n: 0 };
  for (const [path, times] of opens) {
    let from = 0;
    times.forEach((t, i) => {
      while (t - times[from] > SAME_PAGE_MINUTES * 60_000) from++;
      if (i - from + 1 > best.n) best = { path, n: i - from + 1 };
    });
  }
  return best;
}

// The signs, strongest first. A strong one is enough on its own; two weak ones are needed otherwise.
export function signalsOf(all) {
  const steps = cleanSteps(all);
  const views = steps.filter((s) => s.kind === 'pageview');
  const out = [];
  const stuck = [...new Set(steps.filter((s) => s.kind === 'event' && /stuck|_fail|error/.test(s.target)).map((s) => s.target))];
  if (stuck.length) out.push({ code: 'said_stuck', strong: true, detail: stuck.join(', ') });
  const page = samePage(steps);
  if (page.n >= SAME_PAGE) out.push({ code: 'same_page_again', strong: true, detail: `${page.path} opened ${page.n} times in ${SAME_PAGE_MINUTES} minutes` });
  const [event] = top(count(steps.filter((s) => s.kind === 'event').map((s) => `${s.target} on ${s.path}`)));
  if (event && event[1] >= SAME_EVENT) out.push({ code: 'same_button_again', strong: true, detail: `${event[0]}, ${event[1]} times` });
  const help = steps.find((s) => (s.kind === 'click' && HELP_LINK.test(s.target)) || (s.kind === 'pageview' && HELP_PAGE.test(s.path)));
  if (help) out.push({ code: 'looked_for_help', strong: false, detail: help.kind === 'click' ? help.target : help.path });
  if (views.length >= MANY_PAGES) out.push({ code: 'many_pages', strong: false, detail: `${views.length} pageviews` });
  return out;
}

// rows: { site, t, kind, path, target, visitor, source, country, city, browser, os }, in any order.
export function stuckJourneys(rows) {
  const by = new Map();
  for (const r of rows) {
    const key = `${r.site}|${r.visitor}`;
    (by.get(key) || by.set(key, []).get(key)).push(r);
  }
  const out = [];
  for (const list of by.values()) {
    list.sort((a, b) => ms(a.t) - ms(b.t));
    const steps = list.map((r) => ({ t: `${String(r.t).slice(0, 19).replace(' ', 'T')}Z`, kind: r.kind === 'click' || r.kind === 'event' ? r.kind : 'pageview', path: String(r.path || ''), target: String(r.target || '') }));
    const signals = signalsOf(steps);
    const strong = signals.filter((s) => s.strong).length;
    if (!strong && signals.length < 2) continue;
    const seconds = Math.round((ms(steps.at(-1).t) - ms(steps[0].t)) / 1000);
    if (seconds < MIN_SECONDS && !signals.some((s) => s.code === 'said_stuck')) continue;
    const first = list[0];
    const views = steps.filter((s) => s.kind === 'pageview');
    out.push({
      site: first.site,
      visitor: String(first.visitor || '').slice(0, 6),
      first: steps[0].t,
      last: steps.at(-1).t,
      minutes: Math.round(seconds / 60),
      place: [first.city, first.country].filter(Boolean).join(', '),
      system: [first.browser, first.os].filter(Boolean).join(' · '),
      source: String(list.find((r) => isKnown(r.source))?.source || sourceOf(first)),
      pageviews: views.length,
      signals: signals.map(({ code, detail }) => ({ code, detail })),
      score: strong * 10 + signals.length,
      pages: top(count(views.map((s) => s.path))).slice(0, 5).map(([path, n]) => ({ path, views: n })),
      steps: steps.slice(-MAX_STEPS),
    });
  }
  return out.sort((a, b) => ms(b.last) - ms(a.last)).slice(0, MAX_JOURNEYS);
}
