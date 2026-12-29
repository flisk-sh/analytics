// Plain sentences about the numbers, so the dashboard says what to look at, not only draws it.
// Pure: everything comes from the overview, three top lists, how visits begin and the busiest page's click counts, all already cached.
import { isKnown } from './source.js';

export const MIN_VISITORS = 30;
export const MIN_CLICKS = 30;
const DEAD_SHARE = 0.5;
const MAX = 3;
const day = (t) => new Date(`${String(t).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmt = (n) => n.toLocaleString('en-US');

// Below this a page is not named: it can be a mistyped or missing address (a 404 is counted like any page).
const MIN_NAMED = 5;
// Bot buckets holding this share of all visits spoil the pages, sources and links lists.
const BOT_SHARE = 0.2;

// A bucket with 100 or more visits, almost all of one page, five times a normal bucket, was not people.
function botBuckets(series = []) {
  const busy = series.map((s) => s.vs).filter(Boolean).sort((a, b) => a - b);
  if (!busy.length || series.length < 7) return [];
  const median = busy[Math.floor((busy.length - 1) / 2)];
  return series.filter((s) => s.vs >= 100 && s.vs >= median * 5 && s.pv / s.vs <= 1.05);
}

// Bots hold so much of these buckets that a rate over them says nothing about people.
export function botsSpoil(series = []) {
  const bots = botBuckets(series);
  return bots.length > 0 && sum(bots) >= sum(series) * BOT_SHARE;
}

const sum = (list) => list.reduce((n, s) => n + (s.vs || 0), 0);

function spike({ bots, spoiled }) {
  if (!bots.length) return null;
  const days = [...new Set(bots.map((s) => day(s.t)))];
  const when = days.length > 3 ? `${days.length} days` : days.join(' and ');
  const advice = spoiled ? 'They are too much of this period to advise on pages, sources or links.' : 'Leave them out when you judge these numbers.';
  return `${when} ${days.length > 1 ? 'look' : 'looks'} like bots, not people: ${fmt(sum(bots))} visits, almost all of one page. ${advice}`;
}

// Many reach the home page and few open anything else. A translated home page is still the home page.
function homeStop({ pages = [] }) {
  const home = pages.find((p) => p.k === '/');
  const next = pages.find((p) => p.k !== '/' && !/^\/[a-z]{2}(-[A-Za-z]{2})?\/?$/.test(p.k));
  if (!home || !next || home.v < MIN_VISITORS || next.v >= home.v * 0.15) return null;
  const other = next.v < MIN_NAMED ? `No other page got more than ${fmt(next.v)}.` : `The next most opened page, ${next.k}, got ${fmt(next.v)}.`;
  return `${fmt(home.v)} visitors opened the home page. ${other} Make the next step easier to see.`;
}

function topSource({ sources = [], visitors }) {
  const top = sources.find((s) => isKnown(s.k));
  if (!top || top.v < 10 || top.v < visitors * 0.2) return null;
  return `${top.k} sent ${fmt(top.v)} of ${fmt(visitors)} visitors, more than any other source. Improve the page that links to you there.`;
}

function topExit({ links = [] }) {
  const top = links[0];
  return top && top.v >= 10 ? `The most clicked link out is ${top.k} (${fmt(top.v)} clicks). Check that you want people to leave there.` : null;
}

// Half or more of the clicks on the busiest page hit nothing clickable.
function deadClicks({ clicks }) {
  const worst = (clicks?.rows || []).filter((r) => r.n >= MIN_CLICKS && r.dead >= r.n * DEAD_SHARE).sort((a, b) => b.dead / b.n - a.dead / a.n)[0];
  if (!worst) return null;
  const when = clicks.days ? ` in the last ${clicks.days} days` : '';
  return `On ${clicks.page}, ${fmt(worst.dead)} of ${fmt(worst.n)} ${worst.dev} clicks${when} (${Math.round((worst.dead / worst.n) * 100)}%) hit nothing clickable. Open the click heatmap and see what people expect to work.`;
}

// The first page that loses the most visits, when it loses more than the site as a whole: that page is where to begin.
// A small site has no such page, because a few visits say nothing.
const MIN_LANDINGS = 20;
function worstStart({ start }) {
  if (!start?.total.visits) return null;
  const all = start.total.one / start.total.visits;
  const worst = start.page.filter((p) => p.visits >= MIN_LANDINGS && p.one / p.visits > all).sort((a, b) => b.one - a.one)[0];
  return worst ? `${fmt(worst.one)} of ${fmt(worst.visits)} visits that began on ${worst.k} saw no other page, more than on the rest of the site. Begin there to lower the bounce rate.` : null;
}

// Visits that count as bounces although something else was recorded. An event can also come from code, so this does not say that
// the person was happy.
function busyBounces({ start }) {
  const one = start?.total.one || 0, acted = one - (start?.total.quiet || 0);
  return one >= MIN_LANDINGS && acted >= one * 0.1 ? `${fmt(acted)} of the ${fmt(one)} visits that count as bounces also opened a link out or sent an event. See Link clicks and Events before you call them lost.` : null;
}

// The one sentence that stops a site from being changed again and again: a rate that moved within chance did not move (docs/adr/0032).
function bounceMoved({ current, previous, change }) {
  if (!change || current?.bounceRate == null || previous?.bounceRate == null) return null;
  const now = `${current.bounceRate}%`, was = `${previous.bounceRate}%`, visits = `${fmt(change.visitsBefore)} visits before and ${fmt(change.visits)} now`;
  if (change.verdict === 'unclear') return `The bounce rate is ${now}, and it was ${was} in the period before. With ${visits} that can be chance. Wait for more visits before you change the site for it.`;
  return `The bounce rate went ${change.verdict === 'lower' ? 'down' : 'up'} from ${was} to ${now}. With ${visits} that is more than chance.`;
}

export function insights(overview, lists) {
  const visitors = overview.current?.visitors || 0;
  if (visitors < MIN_VISITORS) return { items: [], note: `Not enough data yet: insights start at ${MIN_VISITORS} visitors.` };
  const bots = botBuckets(overview.series);
  const spoiled = botsSpoil(overview.series);
  const all = { ...lists, visitors, bots, spoiled, current: overview.current, previous: overview.previous, change: overview.bounceChange };
  const rules = spoiled ? [spike, deadClicks] : [spike, bounceMoved, deadClicks, worstStart, busyBounces, homeStop, topSource, topExit];
  const items = rules.map((rule) => rule(all)).filter(Boolean).slice(0, MAX);
  return { items, note: items.length ? '' : 'Nothing stands out in this period.' };
}
