import { beforeEach, expect, setSystemTime, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { handleBeacon, resetSitesCache } from '../src/ingest.js';
import { cleanHref, recordClicks } from '../src/clicks.js';
import { heatmap, scrollDepth } from '../src/heatmap.js';
import { handle } from '../src/index.js';
import { makeSession } from './session.js';
import { createToken } from '../src/tokens.js';
import { beacon, fakeEnv, sqliteD1 } from './helpers.js';
import { trackerSrc } from './tracker-src.js';

beforeEach(() => resetSitesCache());

const NOW = Date.parse('2026-12-18T12:00:00Z');
const env = (over = {}) => fakeEnv({ DB: sqliteD1(), ...over });
const batch = (c, over = {}) => ({ d: 'flisk.sh', e: 'clicks', p: '/', v: 'desktop', s: 'sid', c, ...over });

// a.js in a small fake browser with a real-looking tree: elements know their parent, id and text.
function browser({ nav = {}, height = 4000, reload = false } = {}) {
  const src = trackerSrc;
  const sent = [], on = {}, docOn = {};
  const el = (tagName, props = {}, parent = null) => {
    const e = { tagName, parent, id: '', getAttribute: (k) => props.attrs?.[k] ?? null, ...props };
    e.matches = (s) => s.split(',').some((x) => x.trim().toUpperCase() === tagName);
    e.closest = (sel) => {
      for (let n = e; n; n = n.parent) {
        for (const part of sel.split(',')) {
          const p = part.trim();
          if (p === '[id]' && n.id) return n;
          if (p === 'a[href]' && n.tagName === 'A' && n.href) return n;
          if (/^\[data-/.test(p) && n.getAttribute(p.slice(1, -1)) != null) return n;
          if (/^[a-z]+$/.test(p) && n.tagName === p.toUpperCase()) return n;
        }
      }
      return null;
    };
    return e;
  };
  const document = { currentScript: { getAttribute: (k) => (k === 'data-domain' ? 'flisk.sh' : null) }, documentElement: { getAttribute: () => null, scrollWidth: 1280, scrollHeight: height }, referrer: '', visibilityState: 'visible', addEventListener: (k, f) => { (docOn[k] ||= []).push(f); } };
  const loc = { pathname: '/', search: '', hash: '', href: 'https://flisk.sh/', host: 'flisk.sh' };
  const g = { document, navigator: { userAgent: 'Chrome', sendBeacon: (_u, b) => { sent.push(JSON.parse(b)); return true; }, ...nav }, location: loc, history: { pushState() {} }, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener: (k, f) => { (on[k] ||= []).push(f); }, innerWidth: 1280, innerHeight: 800, scrollY: 0, performance: { getEntriesByType: () => [{ type: reload ? 'reload' : 'navigate' }] }, URL, URLSearchParams, setTimeout: (f) => f() };
  const win = new Function(...Object.keys(g), `${src}; return { scroll: (y) => { scrollY = y; } };`)(...Object.values(g));
  const click = (target, pageX, pageY) => on.click.forEach((f) => f({ target, composedPath: () => [target], pageX, pageY }));
  const hide = () => on.pagehide.forEach((f) => f());
  const scroll = (y) => { win.scroll(y); on.scroll.forEach((f) => f()); };
  return { sent, on, el, click, hide, scroll, loc, history: g.history };
}

test('a.js sends page height, viewport, tag, section id, link target, data-cta and the words of a dead click', () => {
  const b = browser();
  const pricing = b.el('SECTION', { id: 'pricing' });
  const link = b.el('A', { href: 'https://flisk.sh/docs/?utm_source=x#install', innerText: 'Read the docs', attrs: { 'data-cta': 'pricing_docs' } }, pricing);
  const faq = b.el('SECTION', { id: 'faq' });
  const p = b.el('P', { textContent: '\n   Can I run two projects at once? Yes, each gets its own ports.  ' }, faq);
  const out = b.el('A', { href: 'https://github.com/flisk-sh/flisk-cli?tab=readme#top', innerText: 'GitHub' }, faq);
  b.click(link, 640, 3100.4);
  b.click(p, 320, 3600);
  b.click(out, 100, 3700);
  b.hide();
  const c = b.sent.find((m) => m.e === 'clicks').c;
  expect(c[0]).toEqual({ x: 0.5, y: 3100, k: 'ctl', t: 'Read the docs', h: 4000, w: 1280, g: 'A', s: 'pricing', n: 'pricing_docs', a: 'flisk.sh/docs/#install' });
  expect(c[1]).toEqual({ x: 0.25, y: 3600, k: 'dead', t: 'P', h: 4000, w: 1280, g: 'P', s: 'faq', i: 'Can I run two projects at once? Yes, each gets its own ports' });
  expect(c[2].a).toBe('github.com/flisk-sh/flisk-cli#top'); // the query never leaves the page
  expect(JSON.stringify(b.sent)).not.toContain('utm_source=x');
});

test('a.js sends the scroll depth once per page view, as a share of the page height', () => {
  const b = browser({ height: 4000 });
  b.scroll(1200); // bottom of the view at 2000 of 4000
  b.scroll(400);
  b.hide();
  b.hide(); // pagehide and visibilitychange both fire: still one beacon
  const s = b.sent.filter((m) => m.e === 'scroll');
  expect(s).toEqual([{ e: 'scroll', p: '/', v: 'desktop', m: 0.5, f: -1, d: 'flisk.sh', s: 'sid', t: '' }]);
});

test('a view hidden and shown again sends its depth again only when it got deeper, with the depth it sent before', () => {
  const b = browser({ height: 4000 });
  b.scroll(1200); // 2000 of 4000
  b.hide(); // a tab switch
  b.hide(); // back, no further: nothing new
  b.scroll(2400); // 3200 of 4000
  b.hide(); // the page is left
  expect(b.sent.filter((m) => m.e === 'scroll').map((m) => [m.m, m.f])).toEqual([[0.5, -1], [0.8, 0.5]]);
});

test('a reload sends no scroll depth, as it sends no pageview', () => {
  const b = browser({ height: 1000, reload: true });
  b.scroll(200);
  b.hide();
  expect(b.sent).toEqual([]);
});

test('a.js sends the depth of the page being left when a single-page app changes route', () => {
  const b = browser({ height: 1000 });
  b.scroll(200); // 1000 of 1000: the bottom
  b.loc.pathname = '/docs/';
  b.on.popstate.forEach((f) => f());
  expect(b.sent.filter((m) => m.e === 'scroll')).toEqual([expect.objectContaining({ p: '/', m: 1 })]);
  b.hide();
  expect(b.sent.filter((m) => m.e === 'scroll').map((m) => m.p)).toEqual(['/', '/docs/']);
});

test('no scroll depth under Do Not Track or Global Privacy Control', () => {
  for (const nav of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) {
    const b = browser({ nav });
    expect(b.on.scroll).toBeUndefined();
    b.on.pagehide?.forEach((f) => f());
    expect(b.sent.filter((m) => m.e === 'scroll')).toHaveLength(0);
  }
});

test('the new click fields are stored, cleaned, and a link on the site is kept as its path', async () => {
  const e = env();
  await handleBeacon(beacon(batch([
    { x: 0.5, y: 3100, k: 'ctl', t: 'Read the docs', h: 4000, w: 1280, g: 'A', s: 'pricing', n: 'Pricing_Docs', a: 'flisk.sh/docs/#install' },
    { x: 0.2, y: 50, k: 'ctl', t: 'GitHub', h: 4000.6, w: 1280, g: 'A', s: 'top', a: 'github.com/flisk-sh/flisk-cli?tab=1#x' },
    { x: 0.3, y: 3600, k: 'dead', t: 'p', h: -1, w: 'wide', g: '<script>', s: '1bad id', a: 'javascript:alert(1)', i: '  Can I run\n two   projects  ' },
  ])), e, NOW);
  const rows = e.DB.db.query('SELECT target, ph, vw, tag, sec, href, cta, txt FROM clicks ORDER BY rowid').all();
  expect(rows).toEqual([
    { target: 'Read the docs', ph: 4000, vw: 1280, tag: 'a', sec: 'pricing', href: '/docs/#install', cta: 'pricing_docs', txt: '' },
    { target: 'GitHub', ph: 4001, vw: 1280, tag: 'a', sec: 'top', href: 'github.com/flisk-sh/flisk-cli', cta: '', txt: '' },
    { target: 'p', ph: 0, vw: 0, tag: '', sec: '', href: '', cta: '', txt: 'Can I run two projects' },
  ]);
  expect(cleanHref('www.flisk.sh/', 'flisk.sh')).toBe('/');
  expect(cleanHref('flisk.shop/x', 'flisk.sh')).toBe('flisk.shop/x');
  expect(cleanHref('mailto:me@x.com', 'flisk.sh')).toBe('');
});

test('on a private site only the place, kind, tag and size stay', async () => {
  const e = env();
  await recordClicks(e, 'chat.flisk.si', batch([{ x: 0.5, y: 10, k: 'dead', t: 'p', h: 900, w: 390, g: 'P', s: 'chat-a1b2', a: 'chat.flisk.si/c/123', n: 'x', i: 'my medical question' }], { v: 'mobile' }), NOW);
  expect(e.DB.db.query('SELECT target, ph, vw, tag, sec, href, cta, txt FROM clicks').all()).toEqual([{ target: 'p', ph: 900, vw: 390, tag: 'p', sec: '', href: '', cta: '', txt: '' }]);
});

test('before the migration has run, clicks are still written to the old columns', async () => {
  const db = new Database(':memory:');
  db.exec("CREATE TABLE clicks (site TEXT, day TEXT, page TEXT, dev TEXT, x INTEGER, y INTEGER, kind TEXT, target TEXT); CREATE TABLE click_days (day TEXT PRIMARY KEY, n INTEGER NOT NULL);");
  const stmt = (sql, args = []) => ({ sql, args, bind: (...a) => stmt(sql, a), first: async () => db.query(sql).get(...args) ?? null });
  const DB = { prepare: (sql) => stmt(sql), batch: async (list) => db.transaction(() => list.map((s) => db.query(s.sql).run(...s.args)))() };
  expect(await recordClicks({ DB }, 'flisk.sh', batch([{ x: 0.5, y: 10, k: 'ctl', t: 'Go', h: 900, s: 'top' }]), NOW)).toBe(1);
  expect(db.query('SELECT target FROM clicks').all()).toEqual([{ target: 'Go' }]);
  expect(db.query('SELECT n FROM click_days').get()).toEqual({ n: 1 }); // counted once, not twice
});

test('a scroll beacon adds one view to its tenth of the page, under the click cap, and not under Do Not Track', async () => {
  const e = env({ CLICKS_PER_DAY: '4' });
  const sb = (m, over = {}, h = {}) => beacon({ d: 'flisk.sh', e: 'scroll', p: '/?a=1', v: 'mobile', m, ...over }, h);
  for (const m of [0.05, 0.42, 0.49, 1]) await handleBeacon(sb(m), e, NOW);
  await handleBeacon(sb(0.7), e, NOW); // past the cap of 4
  await handleBeacon(sb(0.7, {}, { dnt: '1' }), e, NOW + 864e5);
  for (const bad of [-0.1, 'x', Infinity]) await handleBeacon(sb(bad), e, NOW + 864e5);
  await handleBeacon(sb(0.3, { v: 'tv' }), e, NOW + 864e5);
  expect(e.DB.db.query('SELECT site, day, page, dev, depth, n FROM scrolls ORDER BY depth').all()).toEqual([
    { site: 'flisk.sh', day: '2026-12-18', page: '/', dev: 'mobile', depth: 0, n: 1 },
    { site: 'flisk.sh', day: '2026-12-18', page: '/', dev: 'mobile', depth: 40, n: 2 },
    { site: 'flisk.sh', day: '2026-12-18', page: '/', dev: 'mobile', depth: 100, n: 1 },
  ]);
  expect(e.points).toHaveLength(0);
});

test('a deeper second beacon for the same view moves it to the new tenth; a page shorter than the window counts as the bottom', async () => {
  const e = env();
  const sb = (m, f) => beacon({ d: 'flisk.sh', e: 'scroll', p: '/', v: 'desktop', m, f });
  await handleBeacon(sb(0.5, -1), e, NOW);
  await handleBeacon(sb(0.8, 0.5), e, NOW); // the same view, deeper after a tab switch
  await handleBeacon(sb(0.55, 0.5), e, NOW); // same tenth: nothing changes
  await handleBeacon(sb(1.4, -1), e, NOW); // a short page
  const rows = e.DB.db.query("SELECT depth, n FROM scrolls WHERE n > 0 ORDER BY depth").all();
  expect(rows).toEqual([{ depth: 80, n: 1 }, { depth: 100, n: 1 }]);
});

test('scrollDepth gives the share of views that reached each tenth and the median', () => {
  const s = scrollDepth([{ dev: 'desktop', depth: 20, n: 2 }, { dev: 'desktop', depth: 50, n: 1 }, { dev: 'desktop', depth: 100, n: 1 }]);
  expect(s.views).toBe(4);
  expect(s.reached.map((r) => r.share)).toEqual([1, 1, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25]);
  expect(s.median_depth).toBe(0.5);
  expect(scrollDepth([]).median_depth).toBeNull();
});

// flisk.sh's home page, the way the new a.js reports it.
function seed(e) {
  const ins = e.DB.db.query('INSERT INTO clicks (site, day, page, dev, x, y, kind, target, ph, vw, tag, sec, href, cta, txt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const add = (n, day, dev, x, y, kind, target, tag, sec, href = '', cta = '', txt = '') => { for (let i = 0; i < n; i++) ins.run('flisk.sh', day, '/', dev, x, y, kind, target, dev === 'mobile' ? 9800 : 6200, dev === 'mobile' ? 390 : 1440, tag, sec, href, cta, txt); };
  add(5, '2026-12-17', 'desktop', 62, 4620, 'ctl', 'See pricing', 'a', 'pricing', '/#pricing', 'pricing_link');
  add(3, '2026-12-16', 'desktop', 33, 620, 'ctl', 'Try it in your browser', 'a', 'top', '/#play', 'hero_sandbox');
  add(2, '2026-12-16', 'mobile', 50, 1300, 'ctl', 'Run the agent loop', 'button', 'agent-loop', '', 'path_agent');
  add(6, '2026-12-15', 'desktop', 30, 5320, 'dead', 'p', 'p', 'faq', '', '', 'Can I run two projects at once?');
  add(2, '2026-12-15', 'mobile', 40, 8100, 'dead', 'div', 'div', 'faq');
  add(1, '2026-12-14', 'desktop', 70, 900, 'dead', 'div', '', ''); // from an older a.js
  add(1, '2026-11-01', 'desktop', 50, 50, 'ctl', 'Too old', 'a', 'top'); // outside 30 days
  ins.run('flisk.sh', '2026-12-17', '/docs/', 'desktop', 10, 10, 'ctl', 'Docs', 0, 0, '', '', '', '', '');
  ins.run('chat.flisk.si', '2026-12-17', '/', 'desktop', 10, 10, 'ctl', 'Theirs', 0, 0, '', '', '', '', '');
  const sc = e.DB.db.query('INSERT INTO scrolls (site, day, page, dev, depth, n) VALUES (?, ?, ?, ?, ?, ?)');
  sc.run('flisk.sh', '2026-12-17', '/', 'desktop', 10, 4);
  sc.run('flisk.sh', '2026-12-17', '/', 'desktop', 40, 3);
  sc.run('flisk.sh', '2026-12-16', '/', 'mobile', 60, 2);
  sc.run('flisk.sh', '2026-12-16', '/', 'mobile', 100, 1);
}

test('heatmap sums one page by section and element, lists dead spots and scroll depth, and says what stands out', async () => {
  const e = env();
  seed(e);
  const h = await heatmap(e, 'flisk.sh', new URLSearchParams('page=/'), NOW);
  expect([h.schema, h.site, h.page, h.dev, h.days, h.since, h.until]).toEqual(['flisk.heatmap/1', 'flisk.sh', '/', 'all', 30, '2026-11-19', '2026-12-18']);
  expect(h.totals).toEqual({ clicks: 19, dead: 9, dead_share: 0.474, by_device: expect.arrayContaining([{ dev: 'desktop', clicks: 15, dead: 7 }, { dev: 'mobile', clicks: 4, dead: 2 }]) });
  expect(h.layout.page_height_px).toEqual({ desktop: 6200, mobile: 9800 });
  expect(h.sections.map((s) => [s.section, s.clicks, s.dead])).toEqual([['#faq', 8, 8], ['#pricing', 5, 0], ['#top', 3, 0], ['#agent-loop', 2, 0], [null, 1, 1]]);
  expect(h.elements[0]).toEqual({ section: '#faq', kind: 'dead', dead: true, clicks: 6, label: 'p', text: 'Can I run two projects at once?', tag: 'p', href: null, cta: null, x_avg: 0.3, y_avg_px: 5320 });
  expect(h.elements.find((x) => x.cta === 'pricing_link')).toMatchObject({ section: '#pricing', clicks: 5, label: 'See pricing', href: '/#pricing', dead: false });
  expect(h.dead_spots.map((d) => d.clicks)).toEqual([6, 2, 1]);
  expect(h.clicks).toHaveLength(19);
  expect(h.clicks[0]).toEqual({ day: '2026-12-17', dev: 'desktop', x: 0.62, y_px: 4620, y_share: 0.745, page_height_px: 6200, viewport_px: 1440, dead: false, tag: 'a', label: 'See pricing', text: null, href: '/#pricing', cta: 'pricing_link', section: '#pricing' });
  expect(h.clicks_truncated).toBe(false);
  expect(h.scroll).toMatchObject({ views: 10, median_depth: 0.4, by_device: { desktop: 0.1, mobile: 0.6 } });
  expect(h.pages).toEqual([{ page: '/', clicks: 19 }, { page: '/docs/', clicks: 1 }]);
  expect(h.summary).toEqual([
    '19 clicks on / in the last 30 days. 9 (47%) hit nothing clickable.',
    'Most clicked: "See pricing" (data-cta pricing_link) in #pricing (5), "Try it in your browser" (data-cta hero_sandbox) in #top (3), "Run the agent loop" (data-cta path_agent) in #agent-loop (2).',
    '#faq has the most clicks on nothing clickable: 8 of 8, mostly on p "Can I run two projects at once?". Make that clickable or make it look less like a link.',
    'Busiest section: #faq with 8 clicks.',
    '10 page views measured for scroll: 30% get halfway down, 10% reach the bottom.',
    '1 click has no section: an older a.js, or a click outside any element with an id.',
  ]);
  expect(h.summary.join(' ')).not.toMatch(/\u2014/); // no em-dashes
});

test('heatmap filters by device and days, caps raw clicks and can leave them out', async () => {
  const e = env();
  seed(e);
  const m = await heatmap(e, 'flisk.sh', new URLSearchParams('page=/&dev=mobile&days=7&limit=1'), NOW);
  expect([m.dev, m.since, m.totals.clicks, m.clicks.length, m.clicks_truncated]).toEqual(['mobile', '2026-12-12', 4, 1, true]);
  expect(m.scroll.views).toBe(3);
  const none = await heatmap(e, 'flisk.sh', { page: '/', limit: 0 }, NOW);
  expect([none.clicks.length, none.totals.clicks]).toEqual([0, 19]);
  const empty = await heatmap(e, 'flisk.sh', new URLSearchParams('page=/nothing/&dev=tv&days=999'), NOW);
  expect([empty.dev, empty.days, empty.totals.clicks, empty.scroll.views]).toEqual(['all', 30, 0, 0]);
  expect(empty.summary).toEqual(['No clicks or scroll data for /nothing/ in the last 30 days.']);
});

const get = (e, path, headers) => handle(new Request(`https://analytics.flisk.si${path}`, { headers }), e);

test('GET /api/heatmap needs a sign-in or an API key and an owned site, and holds no visitor data', async () => {
  const e = env();
  seed(e);
  e.DB.db.query("INSERT INTO clicks (site, day, page, dev, x, y, kind, target) VALUES ('flisk.sh', ?, '/', 'desktop', 1, 1, 'ctl', 'Today')").run(new Date().toISOString().slice(0, 10));
  expect((await get(e, '/api/heatmap?site=flisk.sh')).status).toBe(401);
  const { token } = await createToken(e, 'odykyi', 'agent');
  const res = await get(e, '/api/heatmap?site=flisk.sh&page=/', { authorization: `Bearer ${token}` });
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('application/json');
  expect(res.headers.get('set-cookie')).toBeNull();
  const body = await res.json();
  expect(body.schema).toBe('flisk.heatmap/1');
  expect(body.totals.clicks).toBeGreaterThan(0);
  expect(JSON.stringify(body)).not.toMatch(/203\.0\.113|"sid"|visitor/);
  const cookie = (await makeSession(e, 'odykyi')).split(';')[0];
  expect((await get(e, '/api/heatmap?site=flisk.sh', { cookie })).status).toBe(200);
  expect((await get(e, '/api/heatmap?site=theirs.example', { cookie })).status).toBe(404);
  expect((await get(e, '/api/heatmap?site=nope', { cookie })).status).toBe(404);
});

test('GET /api/heatmap says to run the migration when the new columns are missing', async () => {
  const e = env();
  e.DB.db.exec('DROP TABLE scrolls');
  const cookie = (await makeSession(e, 'odykyi')).split(';')[0];
  const res = await get(e, '/api/heatmap?site=flisk.sh', { cookie });
  expect(res.status).toBe(502);
  expect((await res.json()).error).toContain('migrations/0001_heatmap.sql');
});

test('the click_heatmap MCP tool answers with the same data, for owned sites only', async () => {
  setSystemTime(new Date('2026-12-28T12:00:00Z')); // the clicks of seed() are from December, and the tool shows the last 30 days
  const e = env();
  seed(e);
  const { token } = await createToken(e, 'odykyi', 'agent');
  const call = async (args) => (await (await handle(new Request('https://analytics.flisk.si/mcp', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'click_heatmap', arguments: args } }) }), e)).json()).result;
  const ok = await call({ site: 'flisk.sh', page: '/', days: 30, limit: 0 });
  const h = JSON.parse(ok.content[0].text);
  expect(h.schema).toBe('flisk.heatmap/1');
  expect(h.sections.length).toBeGreaterThan(0);
  expect((await call({ site: 'theirs.example' })).isError).toBe(true);
  setSystemTime();
});
