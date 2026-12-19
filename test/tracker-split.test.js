import { test, expect } from 'bun:test';
import { read } from './tracker-src.js';

// a.js in a fake browser that records the scripts it adds.
function boot(src = 'https://flisk.sh/a.js') {
  const added = [], sent = [], win = {};
  const script = { src, getAttribute: (k) => (k === 'data-domain' ? 'flisk.sh' : null) };
  const document = { currentScript: script, referrer: '', visibilityState: 'visible', documentElement: { getAttribute: () => null },
    addEventListener() {}, createElement: () => ({}), head: { appendChild: (x) => added.push(String(x.src)) } };
  const g = { window: win, document, navigator: { userAgent: 'Chrome', sendBeacon: (_u, b) => sent.push(JSON.parse(b)) },
    location: { pathname: '/', search: '', hash: '', host: 'flisk.sh', href: 'https://flisk.sh/' }, history: {}, addEventListener() {},
    sessionStorage: { getItem: () => 's', setItem() {} }, performance: { getEntriesByType: () => [] } };
  new Function(...Object.keys(g), read('a.js'))(...Object.values(g));
  return { added, sent, win, g };
}

test('a.js counts the visit, then loads h.js from where it came from', () => {
  const { added, sent } = boot();
  expect(sent.map((e) => e.p)).toEqual(['/']);
  expect(added).toEqual(['https://flisk.sh/h.js']);
  expect(boot('https://cdn.example.com/x/a.js?v=2').added).toEqual(['https://cdn.example.com/x/h.js']);
});

test('h.js does nothing without a.js, and starts only once', () => {
  const h = read('h.js');
  const listeners = [];
  expect(() => new Function('window', 'addEventListener', h)({}, () => listeners.push(1))).not.toThrow();
  expect(listeners.length).toBe(0);
  const { win, g } = boot();
  const on = [];
  const run = () => new Function('window', 'addEventListener', 'navigator', 'location', 'document', h)(win, (t) => on.push(t), g.navigator, g.location, g.document);
  run(); const once = on.length; run();
  expect(once).toBeGreaterThan(0);
  expect(on.length).toBe(once);
});
