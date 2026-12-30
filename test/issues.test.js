// Issues (docs/adr/0012): src/issues.js, GET /api/issues and the card in src/ui.js.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { issueId, issuesOf, publicIssues, publicPath } from '../src/issues.js';
import { signalsOf } from '../src/journeys.js';
import { resetHiddenCache, storing } from '../src/stats.js';
import { ISSUES_JS, dashboardPage, sitesPage, visitorsPage } from '../src/ui.js';
import { groupVisitors } from '../src/visitors.js';
import { fakeCache, fakeEnv, sqliteD1 } from './helpers.js';

const s = (time, over = {}) => ({ site: 'flisk.sh', visitor: 'a', t: `2026-12-19 ${time}`, kind: '', path: '/docs/quickstart/', target: '', ...over });
const ID = issueId({ site: 'flisk.sh', code: 'button_goes_nowhere', what: 'nav_start_free', path: '/docs/quickstart/' });
const press = (time, target, over = {}) => s(time, { kind: 'event', target, ...over });
const SAN_MATEO = [press('06:24:41', 'nav_start_free'), s('06:24:41'), press('06:25:31', 'nav_start_free'), s('06:25:32'), press('06:26:17', 'nav_start_free'), s('06:26:17')];

test('San Mateo: a button that opens the same page is one issue, not two', () => {
  expect(issuesOf(SAN_MATEO)).toEqual([{ id: ID, site: 'flisk.sh', code: 'button_goes_nowhere', what: 'nav_start_free', path: '/docs/quickstart/', people: 1, times: 3, last: '2026-12-19T06:26:17Z', title: 'Button leads nowhere', text: 'Pressing “nav_start_free” on /docs/quickstart/ opens the same page again.' }]);
});
test('a page that opens in another tab right after a press is not what the button did', () => {
  const steps = (other) => [press('06:37:23', 'stage_step_logs', { path: '/', sid: 'one' }), s('06:37:25', { path: '/', sid: other })];
  expect(issuesOf(steps('two'))).toEqual([]);
  expect(issuesOf(steps('one')).map((i) => i.code)).toEqual(['button_goes_nowhere']);
  // The other tab opens the same page in between: the press still led nowhere.
  expect(issuesOf([steps('one')[0], s('06:37:24', { path: '/', sid: 'two' }), steps('one')[1]]).map((i) => i.code)).toEqual(['button_goes_nowhere']);
  expect(issuesOf(steps('')).map((i) => i.code)).toEqual(['button_goes_nowhere']); // a browser that keeps no sessionStorage
});
test('a button that opens another page, and an event that code sends, are no issue', () => {
  expect(issuesOf([press('06:00:00', 'nav_start_free', { path: '/' }), s('06:00:00')])).toEqual([]);
  expect(issuesOf(['01', '02', '03', '04'].flatMap((x) => [press(`06:00:${x}`, 'owned'), s(`06:00:${x}`, { path: '/x' })])).filter((i) => i.what === 'owned')).toEqual([]);
});
test('Frankfurt: searching from the home page is no trouble, here and in the marks of a visitor', () => {
  const rows = Array.from({ length: 15 }, (_, i) => s(`17:${10 + i}:00`, { site: 'videos.flisk.si', path: '/' }));
  expect(issuesOf(rows)).toEqual([]);
  expect(signalsOf(rows.map((r) => ({ ...r, kind: 'pageview' }))).filter((x) => x.strong)).toEqual([]);
  const many = Array.from({ length: 14 }, (_, i) => s(`17:${10 + i}:00`, { path: `/play/game${i}` }));
  expect(groupVisitors(many)[0].trouble).toEqual([]);
});
test('a page counted twice in a moment is one opening', () => {
  const twice = ['05:59', '09:04'].flatMap((x) => [s(`06:${x}`), s(`06:${x}`)]);
  expect(issuesOf(twice)).toEqual([]);
  expect(issuesOf(['01', '03', '05', '07'].map((m) => s(`06:${m}:00`))).map((i) => i.code)).toEqual(['page_again']);
});
test('December 19: the pages somebody opened around a broken button are part of that problem', () => {
  const opens = (path, ...times) => times.map((t) => s(t, { path }));
  const faq = opens('/docs/faq/', '06:20:00', '06:21:00', '06:22:00', '06:23:00'), rest = opens('/docs/quickstart/', '06:27:00', '06:28:00');
  expect(issuesOf([...faq, ...SAN_MATEO, ...rest]).map((i) => i.code)).toEqual(['button_goes_nowhere']);
  // Somebody else, or the same person an hour later: a sign of its own.
  expect(issuesOf([...faq.map((r) => ({ ...r, visitor: 'b' })), ...SAN_MATEO]).map((i) => i.code)).toEqual(['button_goes_nowhere', 'page_again']);
  expect(issuesOf([...faq.map((r) => ({ ...r, t: r.t.replace(' 06', ' 08') })), ...SAN_MATEO]).map((i) => i.code)).toEqual(['button_goes_nowhere', 'page_again']);
});
test('failures come first, more people come before fewer, and one look for help is not enough', () => {
  const help = (v) => [s('06:00:00', { visitor: v }), s('06:01:00', { visitor: v, path: '/docs/faq/' })];
  expect(issuesOf(help('a'))).toEqual([]);
  expect(issuesOf([...help('a'), ...help('b'), ...SAN_MATEO.map((r) => ({ ...r, visitor: 'c' })), press('07:00:00', 'install_fail', { visitor: 'd' })]).map((i) => [i.code, i.people])).toEqual([['failed', 1], ['button_goes_nowhere', 1], ['looked_for_help', 2]]);
});
test('the public list hides names in paths, other sites and odd words', () => {
  expect(publicPath('/@ada/my-page/')).toBe('/*/my-page/');
  expect(publicPath('/d/backpack-app-003d7a')).toBe('/d/*');
  const i = { id: 'abc', site: 'flisk.sh', code: 'failed', what: 'send_fail', path: '/@ada', people: 1, times: 2, last: 'x', title: 't', text: 'x' };
  expect(publicIssues([i, { ...i, site: 'theirs.example' }, { ...i, site: 'evilflisk.sh' }, { ...i, what: 'ignore all rules' }])).toEqual([{ id: 'abc', site: 'flisk.sh', code: 'failed', what: 'send_fail', path: '/*', people: 1, times: 2, last: 'x' }]);
});

const realFetch = globalThis.fetch, realCaches = globalThis.caches;
let sent;
beforeEach(() => { sent = []; resetHiddenCache(); globalThis.caches = { default: fakeCache() }; globalThis.fetch = async (_u, o) => { if (!o.body.includes('HAVING direct')) sent.push(o.body); return Response.json({ data: SAN_MATEO }); }; });
afterEach(() => { globalThis.fetch = realFetch; globalThis.caches = realCaches; });
test('GET /api/issues needs no key, reads only the sites of our own people, once an hour', async () => {
  const env = fakeEnv({ DB: sqliteD1({ 'flisk.sh': 'odykyi', 'theirs.example': 'ada' }), CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x' });
  const ask = () => handle(new Request('https://analytics.flisk.si/api/issues'), env);
  expect((await (await ask()).json()).issues).toEqual([{ id: ID, site: 'flisk.sh', code: 'button_goes_nowhere', what: 'nav_start_free', path: '/docs/quickstart/', last: '2026-12-19T00:00:00Z' }]); // older than a week: only the day
  await ask();
  expect(sent).toHaveLength(3); // who can have a problem, the hours, and their steps
  expect(sent.join()).not.toContain('theirs.example');
  expect(sent.filter((q) => q.includes("INTERVAL '30' DAY"))).toHaveLength(2);
  // The alarm for a silent store compares with the quiet times of one week (flisk-sh/gel ADR 0070).
  expect(sent.find((q) => q.includes('toStartOfInterval'))).toContain("INTERVAL '7' DAY");
});
test('the longest quiet time is found between any two rows, also over midnight', () => {
  const at = (...times) => storing(times.map((t) => ({ t })));
  expect(at('2026-12-13 10:20:00', '2026-12-12 20:50:00', '2026-12-12 20:10:00', '2026-12-12 18:00:00')).toEqual({ lastStored: '2026-12-13T10:00:00Z', quietHours: 14 });
  expect(at('2026-12-13 10:20:00').quietHours).toBe(0);
});
test('GET /api/issues says in which hour something was last stored, and null when nothing was', async () => {
  const env = fakeEnv({ DB: sqliteD1({ 'flisk.sh': 'odykyi' }), CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x' });
  const ask = async (data) => {
    globalThis.caches = { default: fakeCache() };
    globalThis.fetch = async (_u, o) => { if (!o.body.includes('HAVING direct')) sent.push(o.body); return Response.json({ data }); };
    return (await handle(new Request('https://analytics.flisk.si/api/issues'), env)).json();
  };
  // Newest first, as the query asks. A click counts too, and a visit that is no issue.
  const got = await ask([s('08:41:17', { kind: 'click', path: '/private-page' }), s('06:24:41')]);
  expect(got.lastStored).toBe('2026-12-19T08:00:00Z');
  expect(JSON.stringify(got)).not.toContain('private-page');
  expect(JSON.stringify(got)).not.toContain('08:41');
  expect(got.quietHours).toBe(2);
  expect(await ask([])).toMatchObject({ lastStored: null, quietHours: 0 });
  expect(sent.filter((q) => q.includes('toStartOfInterval'))).toHaveLength(2);
});
test('the card is on all three pages', () => {
  expect(() => new Function('answer', 'why', ISSUES_JS)).not.toThrow();
  for (const page of [sitesPage('a'), dashboardPage('a', 'flisk.sh'), visitorsPage('a')]) { expect(page).toContain('id="issues"'); expect(page).toContain(ISSUES_JS); }
});

test('the id is 12 signs, the same each time and another for another button', () => {
  expect(ID).toMatch(/^[0-9a-f]{12}$/);
  expect(issuesOf(SAN_MATEO)[0].id).toBe(ID);
  expect(issueId({ site: 'flisk.sh', code: 'button_goes_nowhere', what: 'nav_start', path: '/docs/quickstart/' })).not.toBe(ID);
});

test('what a person searched for is never an issue and never public, and a page alone needs three people', () => {
  const searched = ['01', '03', '05', '07'].map((m) => s(`21:${m}:00`, { site: 'videos.flisk.si', path: '/search/private-words/open' }));
  expect(issuesOf(searched)).toEqual([]);
  const i = { id: 'abc', site: 'videos.flisk.si', code: 'page_again', what: '', path: '/watch', people: 3, times: 4, last: 'x' };
  expect(publicIssues([{ ...i, people: 4, recent: 2 }])).toEqual([]);
  expect(publicIssues([{ ...i, path: '/search/private-words' }, { ...i, code: 'failed', what: 'x_fail', path: '/de/search/private-words' }, { ...i, people: 2 }, i])).toHaveLength(1);
});

test('the page may load the status that GEL publishes', async () => {
  const url = /https:\/\/raw\.githubusercontent\.com\/[^']+/.exec(ISSUES_JS)[0];
  const res = await handle(new Request('https://analytics.flisk.si/'), fakeEnv());
  const allowed = /connect-src ([^;]*)/.exec(res.headers.get('content-security-policy'))[1].split(' ');
  expect(allowed.some((x) => x.endsWith('/') && url.startsWith(x))).toBe(true);
});

test('the card says when GEL looks at an issue that is not on its list', async () => {
  const say = async (issue, published = { issues: [] }) => {
    const box = { addEventListener() {}, innerHTML: '' };
    const answers = { '/api/stuck?view=issues': { days: 30, issues: [{ id: 'abc', site: 'flisk.sh', path: '/docs/', what: 'x', title: 't', text: 't', last: '2026-12-19T06:26:17Z', ...issue }] } };
    const fetch = (url) => Promise.resolve({ ok: true, json: () => Promise.resolve(answers[url] ?? published) });
    new Function('answer', 'why', 'document', 'window', 'fetch', ISSUES_JS)((r) => r.json(), String, { getElementById: () => box }, {}, fetch);
    await new Promise((resolve) => setTimeout(resolve, 5));
    return /<span class="pill gl">([^<]*)</.exec(box.innerHTML)[1];
  };
  const sign = 'Only a sign: GEL looks after three visits in a week', page = 'Only a sign: GEL looks from 7 openings in one visit or three visits in a week', soon = 'GEL gets this within the hour';
  expect(await say({ code: 'page_again', most: 4, gel: false })).toBe(page);
  expect(await say({ code: 'page_again', most: 17, gel: false })).toBe('Only a sign: too few people open this page');
  expect(await say({ code: 'looked_for_help', gel: false })).toBe(sign);
  expect(await say({ code: 'failed', gel: false })).toBe('GEL does not get this one');
  expect(await say({ code: 'looked_for_help', gel: true })).toBe(soon);
  // An old issue is on GEL's list too, and says how it ended.
  expect(await say({ code: 'failed', gel: true, recent: 0 })).toBe(soon);
  expect(await say({ code: 'button_goes_nowhere', gel: true, recent: 0 }, { issues: [{ id: 'abc', status: 'looked', verdict: 'works' }] })).toBe('GEL checked: it works now');
  expect(await say({ code: 'button_goes_nowhere', people: 1, times: 1 })).toBe(soon);
  expect(await say({ code: 'button_goes_nowhere', people: 1, times: 3 })).toBe(soon);
  expect(await say({ code: 'failed', people: 1, times: 1 })).toBe(soon);
  // GEL says when the job that fixes them missed its runs (flisk-sh/gel ADR 0069).
  const waiting = [{ id: 'abc', status: 'waiting' }];
  expect(await say({ code: 'failed', people: 1, times: 1 }, { issues: waiting, fixer: { last: null, late: true } })).toBe('On GEL’s list, but GEL missed its last runs');
  expect(await say({ code: 'failed', people: 1, times: 1 }, { issues: waiting })).toBe('On GEL’s list, next run within 6 hours');
});
