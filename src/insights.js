// Plain sentences about the numbers, so the dashboard says what to look at, not only draws it.
// Pure: everything comes from the overview and three top lists that are already cached.
export const MIN_VISITORS = 30;
const MAX = 3;
const day = (t) => new Date(`${String(t).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmt = (n) => n.toLocaleString('en-US');

// A bucket with 100 or more visits, almost all of one page, five times a normal bucket, was not people.
function spike({ series = [] }) {
  const busy = series.map((s) => s.vs).filter(Boolean).sort((a, b) => a - b);
  if (!busy.length || series.length < 7) return null;
  const median = busy[Math.floor((busy.length - 1) / 2)];
  const top = series.filter((s) => s.vs >= 100 && s.vs >= median * 5 && s.pv / s.vs <= 1.05).sort((a, b) => b.vs - a.vs)[0];
  return top ? `${day(top.t)} looks like bots, not people: ${fmt(top.vs)} visits, almost all of one page. Leave it out when you judge these numbers.` : null;
}

// Many reach the home page and few open anything else. A translated home page is still the home page.
function homeStop({ pages = [] }) {
  const home = pages.find((p) => p.k === '/');
  const next = pages.find((p) => p.k !== '/' && !/^\/[a-z]{2}(-[A-Za-z]{2})?\/?$/.test(p.k));
  if (!home || !next || home.v < MIN_VISITORS || next.v >= home.v * 0.15) return null;
  return `${fmt(home.v)} daily visitors opened the home page. The next most opened page, ${next.k}, got ${fmt(next.v)}. Make the next step easier to see.`;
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

export function insights(overview, lists) {
  const visitors = overview.current?.visitors || 0;
  if (visitors < MIN_VISITORS) return { items: [], note: `Not enough data yet: insights start at ${MIN_VISITORS} daily visitors.` };
  const all = { ...lists, series: overview.series, visitors };
  const items = [spike, homeStop, topSource, topExit].map((rule) => rule(all)).filter(Boolean).slice(0, MAX);
  return { items, note: items.length ? '' : 'Nothing stands out in this period.' };
}
