import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { deadByDevice } from '../src/clicks.js';

const src = readFileSync(new URL('../public/a.js', import.meta.url), 'utf8');

// a.js with just enough of a browser: returns what it sends.
function run() {
  const sent = [], on = {};
  const script = { getAttribute: (k) => (k === 'data-domain' ? 'x.flisk.si' : null) };
  const document = { currentScript: script, documentElement: { getAttribute: () => null, scrollWidth: 1000 }, referrer: '', visibilityState: 'visible', addEventListener() {} };
  const g = { document, navigator: { userAgent: 'Chrome', sendBeacon: (_u, b) => { sent.push(JSON.parse(b)); return true; } }, location: { pathname: '/', search: '', href: 'https://x.flisk.si/', host: 'x.flisk.si' }, history: {}, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener: (k, f) => { (on[k] ||= []).push(f); }, innerWidth: 400, URL, URLSearchParams, setTimeout };
  new Function(...Object.keys(g), src)(...Object.values(g));
  return { sent, on };
}

test('a search field inside a shadow root is stored by its kind, never by what was typed', () => {
  const { sent, on } = run();
  const host = { tagName: 'FLISK-BAR', closest: () => null };
  const input = { tagName: 'INPUT', type: 'search', value: 'secret words', innerText: 'secret words', getAttribute: () => null, matches: () => true, getRootNode: () => ({ host }), closest: (q) => (q.startsWith('a,') ? input : null) };
  on.click.forEach((f) => f({ target: host, composedPath: () => [input, host], pageX: 1, pageY: 1 }));
  on.pagehide.forEach((f) => f());
  expect(sent.at(-1).c).toEqual([{ x: 0.001, y: 1, k: 'ctl', t: 'search', w: 400, g: 'INPUT' }]);
  expect(JSON.stringify(sent)).not.toContain('secret');
});

test('the dead-click counts keep to the page and the days, and leave out the old shadow-host rows', async () => {
  const db = new Database(':memory:');
  db.run('CREATE TABLE clicks (site TEXT, day TEXT, page TEXT, dev TEXT, x INTEGER, y INTEGER, kind TEXT, target TEXT)');
  const add = (day, page, kind, target) => db.run('INSERT INTO clicks VALUES (?, ?, ?, ?, 1, 1, ?, ?)', ['a.si', day, page, 'mobile', kind, target]);
  add('2026-12-05', '/', 'dead', 'div');
  add('2026-12-06', '/', 'ctl', 'Docs');
  add('2026-12-06', '/', 'dead', 'flisk-bar');
  add('2026-12-06', '/', 'dead', 'flisk-footer');
  add('2026-11-01', '/', 'dead', 'div');
  add('2026-12-06', '/docs', 'dead', 'div');
  const env = { DB: { prepare: (q) => ({ bind: (...v) => ({ all: async () => ({ results: db.query(q).all(...v) }) }) }) } };
  expect(await deadByDevice(env, 'a.si', '/', '2026-12-01', '2026-12-07')).toEqual([{ dev: 'mobile', n: 2, dead: 1 }]);
});
