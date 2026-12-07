// Plain sentences about the numbers, so the dashboard says what to look at, not only draws it.
// Pure: everything comes from the overview, three top lists and the busiest page's click counts, all already cached.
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
  return `${fmt(home.v)} daily visitors opened the home page. ${other} Make the next step easier to see.`;
}

function topSource({ sources = [], visitors }) {
  const top = sources.find((s) => !/^direct/i.test(s.k));
  if (!top || top.v < 10 || top.v < visitors * 0.2) return null;
  return `${top.k} sent ${fmt(top.v)} of ${fmt(visitors)} daily visitors, more than any other source. Improve the page that links to you there.`;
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

export function insights(overview, lists) {
  const visitors = overview.current?.visitors || 0;
  if (visitors < MIN_VISITORS) return { items: [], note: `Not enough data yet: insights start at ${MIN_VISITORS} daily visitors.` };
  const bots = botBuckets(overview.series);
  const spoiled = bots.length > 0 && sum(bots) >= sum(overview.series) * BOT_SHARE;
  const all = { ...lists, visitors, bots, spoiled };
  const rules = spoiled ? [spike, deadClicks] : [spike, deadClicks, homeStop, topSource, topExit];
  const items = rules.map((rule) => rule(all)).filter(Boolean).slice(0, MAX);
  return { items, note: items.length ? '' : 'Nothing stands out in this period.' };
}
