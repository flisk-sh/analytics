import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/a.js', import.meta.url), 'utf8');

// a.js opened at a hash, with what it stores, sends and says.
function run(hash, store = {}) {
  const sent = [], said = [];
  const script = { getAttribute: (k) => (k === 'data-domain' ? 'x.flisk.si' : null) };
  const document = { currentScript: script, documentElement: { getAttribute: () => null }, referrer: '', visibilityState: 'visible', addEventListener() {} };
  const g = {
    document, localStorage: store, alert: (m) => said.push(m), setTimeout: (f, _t, ...a) => f(...a),
    navigator: { userAgent: 'Chrome', doNotTrack: '1', sendBeacon: (_u, b) => sent.push(JSON.parse(b)) },
    location: { pathname: '/', search: '', hash, href: 'https://x.flisk.si/' + hash, host: 'x.flisk.si' },
    history: {}, sessionStorage: { getItem: () => 'sid', setItem() {} }, addEventListener() {}, URL, URLSearchParams,
  };
  new Function(...Object.keys(g), src)(...Object.values(g));
  return { sent, said, store };
}

test('the "Don\'t count me" link stops counting and says so', () => {
  const { sent, said, store } = run('#flisk-ignore');
  expect(store.f_no).toBe(1);
  expect(sent).toEqual([]);
  expect(said).toEqual(['Flisk Analytics no longer counts you']);
});

test('a later visit in that browser is not counted and shows nothing', () => {
  const { sent, said } = run('', { f_no: '1' });
  expect(sent).toEqual([]);
  expect(said).toEqual([]);
});

test('#flisk-count counts the browser again and says so', () => {
  const { sent, said, store } = run('#flisk-count', { f_no: '1' });
  expect(store.f_no).toBeUndefined();
  expect(sent.length).toBe(1);
  expect(said).toEqual(['Flisk Analytics counts you']);
});

test('an ordinary visit is counted without a message', () => {
  const { sent, said } = run('');
  expect(sent.length).toBe(1);
  expect(said).toEqual([]);
});
