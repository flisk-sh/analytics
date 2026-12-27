// What goes wrong for visitors, as a short list of problems instead of a list of people (docs/adr/0012). Pure: it takes the rows that
// "Visitors who may be stuck" already reads. A problem names a site, a page and a button, never a visitor.
export const MAX_ISSUES = 40;
const NOWHERE_MS = 3_000; // the same page opens this soon after a press: the button led back to where the person was
const AGAIN_MS = 2 * 60_000;
const DOUBLE_MS = 2_000; // one page twice this fast is one opening counted twice
const PAGE_MS = 15 * 60_000;
// Events that code sends by itself. Nobody pressed them.
export const NOT_PRESSED_NAMES = ['owned', 'key_created', 'loaded', 'ready', 'play', 'hover_open'];
const NOT_PRESSED = new RegExp(`^(${NOT_PRESSED_NAMES.join('|')})$`);
const FAILED = /stuck|_fail|error/;
const HELP = /\/(faq|troubleshooting)(\/|$)/;
export const isHome = (path) => /^\/([a-z]{2}(-[A-Za-z]{2,4})?\/?)?$/.test(path);

const ms = (t) => Date.parse(`${String(t).slice(0, 19).replace(' ', 'T')}Z`);
const kindOf = (r) => (r.kind === 'click' || r.kind === 'event' ? r.kind : 'pageview');

// A search page has what a person typed in its address, and they come back to it on purpose.
const isSearch = (path) => /\/(search|q|find|tag|ask)(\/|$)/i.test(path);

/** The same 12 signs for the same problem, so that a fix can name it (flisk-sh/gel ADR 0064). Not a secret: two 32-bit FNV-1a sums. */
export function issueId({ site, code, what, path }) {
  const sum = (h, text) => { for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
  const text = [site, code, what, path].join('|');
  return (sum(0x811c9dc5, text) + sum(0x9747b28c, text)).slice(0, 12);
}

/** The steps in time order, with a page that one tab counted twice in a moment taken once. */
export function cleanSteps(steps) {
  const out = [], seen = new Map();
  for (const s of [...steps].sort((a, b) => ms(a.t) - ms(b.t))) {
    if (kindOf(s) === 'pageview') {
      const key = `${s.sid || ''}|${s.path}`, before = seen.get(key);
      seen.set(key, ms(s.t));
      if (before !== undefined && ms(s.t) - before <= DOUBLE_MS && kindOf(out.at(-1)) === 'pageview') continue;
    }
    out.push(s);
  }
  return out;
}

// Who meets a button that does not work opens the page again and looks around, so those openings are part of that problem and no
// problem of their own (docs/adr/0018). It counts when both ended within a quarter of an hour.
const withoutTraces = (list) => {
  const buttons = list.filter((p) => p.code !== 'page_again' && p.code !== 'looked_for_help');
  return list.filter((p) => p.code !== 'page_again' || !buttons.some((b) => Math.abs(ms(b.last) - ms(p.last)) <= PAGE_MS));
};

// One visitor on one site: [{ code, what, path, times }]
function problems(steps) {
  const found = new Map();
  const add = (code, what, path) => { const k = `${code}|${what}|${path}`; const p = found.get(k) || { code, what, path, times: 0, last: '' }; p.times++; return found.set(k, p).get(k); };
  const presses = new Map(), opens = new Map(), opened = new Map();
  steps.forEach((s, i) => {
    const t = ms(s.t), kind = kindOf(s);
    const mark = (p) => { p.last = s.t; };
    if (kind === 'event') {
      if (FAILED.test(s.target)) { mark(add('failed', s.target, s.path)); return; }
      if (NOT_PRESSED.test(s.target)) return;
      // A person can have two tabs open. A page that opens in the other one is not what this button did.
      const next = steps.slice(i + 1).find((x) => kindOf(x) === 'pageview' && (!s.sid || !x.sid || x.sid === s.sid));
      if (next && next.path === s.path && ms(next.t) - t <= NOWHERE_MS) mark(add('button_goes_nowhere', s.target, s.path));
      const k = `${s.target}|${s.path}`, times = [...(presses.get(k) || []).filter((x) => t - x <= AGAIN_MS), t];
      presses.set(k, times);
      if (times.length >= 3) mark(add('pressed_again', s.target, s.path));
    } else if (kind === 'pageview') {
      const from = steps[i - 1];
      if (HELP.test(s.path) && from && !HELP.test(from.path)) mark(add('looked_for_help', s.path, from.path));
      // The home page is where people come back to and where some sites search, so it says nothing.
      if (isHome(s.path) || isSearch(s.path) || (from && kindOf(from) === 'click')) return;
      const times = [...(opens.get(s.path) || []).filter((x) => t - x <= PAGE_MS), t];
      opens.set(s.path, times);
      if (times.length >= 4) {
        const p = add('page_again', '', s.path), all = opened.get(s.path) || new Set();
        for (const x of times) all.add(x);
        opened.set(s.path, all);
        p.times = all.size; // how often it was opened, not how often it was too much
        mark(p);
      }
    }
  });
  return withoutTraces([...found.values()]);
}

// Strongest first. A weak one is a problem only when it happened to more than one person.
export const KINDS = {
  failed: { rank: 5, people: 1, title: 'Something failed', say: (i) => `“${i.what}” was reported on ${i.path}.` },
  button_goes_nowhere: { rank: 4, people: 1, title: 'Button leads nowhere', say: (i) => `Pressing “${i.what}” on ${i.path} opens the same page again.` },
  pressed_again: { rank: 3, people: 1, title: 'Pressed again and again', say: (i) => `“${i.what}” on ${i.path} was pressed three times or more within two minutes.` },
  page_again: { rank: 2, people: 1, title: 'Page opened again and again', say: (i) => `${i.path} was opened four times or more within 15 minutes. People may not find the next step there.` },
  looked_for_help: { rank: 1, people: 2, title: 'Looked for help', say: (i) => `After ${i.path} people opened ${i.what}. Something on that page may be unclear.` },
};

/**
 * rows: { site, t, kind, path, target, visitor, sid }, where sid is the tab's code and may be missing. `people` counts visitor
 * codes, and a code is one person on one day: who comes back tomorrow counts again. `most`: how often one visit opened that page. since: `recent` counts the codes from then on, `recentTimes` how often they had it.
 * Returns the first `max` of [{ site, code, title, text, what, path, people, times, last }].
 */
export function issuesOf(rows, { since, max = MAX_ISSUES } = {}) {
  const by = new Map();
  for (const r of rows) { const k = `${r.site}|${r.visitor}`; (by.get(k) || by.set(k, []).get(k)).push({ ...r, path: String(r.path || '/'), target: String(r.target || '') }); }
  const all = new Map();
  for (const [key, list] of by) {
    const site = key.slice(0, key.indexOf('|'));
    for (const p of problems(cleanSteps(list))) {
      const k = [site, p.code, p.what, p.path].join('|');
      const i = all.get(k) || { site, code: p.code, what: p.what, path: p.path, people: 0, times: 0, last: '', ...(since !== undefined && { recent: 0, recentTimes: 0 }) };
      i.people++; i.times += p.times;
      if (p.code === 'page_again') i.most = Math.max(i.most ?? 0, p.times);
      const last = `${String(p.last).slice(0, 19).replace(' ', 'T')}Z`;
      if (since !== undefined && ms(p.last) >= since) { i.recent++; i.recentTimes += p.times; }
      if (last > i.last) i.last = last;
      all.set(k, i);
    }
  }
  const list = [...all.values()].filter((i) => i.people >= KINDS[i.code].people);
  // A button that leads nowhere is also pressed again: say it once.
  const nowhere = new Set(list.filter((i) => i.code === 'button_goes_nowhere').map((i) => `${i.site}|${i.what}|${i.path}`));
  return list.filter((i) => i.code !== 'pressed_again' || !nowhere.has(`${i.site}|${i.what}|${i.path}`))
    .sort((a, b) => KINDS[b.code].rank * 10 + Math.min(b.people, 9) * 5 - KINDS[a.code].rank * 10 - Math.min(a.people, 9) * 5 || b.times - a.times)
    .slice(0, max)
    .map((i) => ({ id: issueId(i), ...i, title: KINDS[i.code].title, text: KINDS[i.code].say(i) }));
}

// The public list for GEL, only of Flisk's own sites. An address can hold a name or a private link, so a part of a path that is not plain
// lower-case words becomes *. A name of a button is ours and has a fixed shape; anything else is left out.
export const publicPath = (path) => String(path).split('/').map((p) => (p === '' || /^[a-z]+(-[a-z]+)*$/.test(p) ? p : '*')).join('/').slice(0, 120);
// A button (its name is ours) goes to GEL from one person on. A page alone needs three visits in a week, or one visit that opened
// it PAGE_OPENINGS times. One visit is enough only for a page that is nobody's own: `known` says that three people opened it on one day (src/issue-list.js).
// The owner agreed to exactly these limits (docs/adr/0018).
export const PAGE_OPENINGS = 7;
export const PAGE_PEOPLE = 3;
const OURS = /^([a-z0-9-]+\.)?flisk\.(si|sh)$/;
const isPage = (i) => i.code === 'page_again' || i.code === 'looked_for_help';
const many = (i) => (i.recent ?? i.people) >= PAGE_PEOPLE;
/** Whether it depends on who else opened this page. The path has only plain words then, so it can stand in a query. */
export const asksKnown = (i) => i.code === 'page_again' && !many(i) && i.most >= PAGE_OPENINGS && OURS.test(i.site) && !isSearch(i.path) && publicPath(i.path) === i.path;
/** Whether GEL gets this issue, and so everybody can read it. */
export function goesToGel(i) {
  if (!OURS.test(i.site) || isSearch(i.path) || isSearch(i.what)) return false;
  return isPage(i) ? many(i) || (asksKnown(i) && i.known === true) : /^[a-z0-9_-]{1,40}$/.test(i.what);
}
const publicWhat = (i) => (i.code === 'looked_for_help' ? publicPath(i.what) : i.what);
export function publicIssues(issues) {
  return issues.filter(goesToGel).map((i) => {
    const what = { id: i.id, site: i.site, code: i.code, what: publicWhat(i), path: publicPath(i.path) };
    // Older than a week, or a page that few visits opened: only the day, and no number, because both could point to one person. The numbers are those of the week.
    if (i.recent === 0 || (isPage(i) && !many(i))) return { ...what, last: `${i.last.slice(0, 10)}T00:00:00Z` };
    return { ...what, people: i.recent ?? i.people, times: i.recentTimes ?? i.times, last: i.last };
  });
}
