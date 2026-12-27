// The public trends list (docs/adr/0013): src/trends.js and GET /api/trends.
import { Database } from 'bun:sqlite';
import { beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { BLOBS, handleBeacon, MOST_BLOBS, resetSitesCache } from '../src/ingest.js';
import { codeOf, MIN_PEOPLE, publicThings, publicTimes, thingOf, trends } from '../src/trends.js';
import { beacon, fakeCache, fakeEnv } from './helpers.js';

beforeEach(() => resetSitesCache());
const games = 'games.flisk.si', videos = 'videos.flisk.si';

test('five people is the least, and no one may lower it', () => {
  expect(MIN_PEOPLE).toBeGreaterThanOrEqual(5);
  expect(publicThings([{ site: games, path: '/play/a', v: 4 }, { site: games, path: '/play/b', v: 5 }])).toEqual([{ site: games, kind: 'play', id: 'b', people: 5 }]);
});

test('only a game and a film of ours are things, and never what somebody typed', () => {
  expect(thingOf(games, '/play/koi-pond')).toEqual({ site: games, kind: 'play', id: 'koi-pond' });
  expect(thingOf(videos, '/watch/vimeo/ramon-who-speaks/1249436870')).toEqual({ site: videos, kind: 'watch', id: '1249436870' });
  for (const [site, path] of [
    [videos, '/search/my+private+words'], [videos, '/search/watch/vimeo/x/123'], [videos, '/watch/vimeo/a/b/123'], [videos, '/watch/vimeo/jane-doe'], [videos, '/watch/peertube/jane/host.example/1'],
    [videos, '/watch/archive/x/123'], [games, '/play/Jane Doe'], [games, '/play/jane@example.com'], [games, '/play/a/b'], [games, '/'], ['flisk.sh', '/play/koi-pond'], ['voto.flisk.si', '/listings/x'], ['ranker.flisk.si', '/compare'], ['ranker.flisk.si', '/a/b/c'], ['ranker.flisk.si', '/a/b c'], ['tools.flisk.si', '/publish'], ['cmd.flisk.si', '/'], ['learn.flisk.si', '/ask'], ['learn.flisk.si', '/verify/jane-doe'], ['evil.example', '/play/koi-pond'],
  ]) expect([path, thingOf(site, path)]).toEqual([path, null]);
});

test('where an address can hold a name, the list has a code that only our catalogue explains', () => {
  // flisk-sh/trends makes the same codes: this value is in its test too.
  expect(codeOf('ranker.flisk.si', 'Acme/Shop-Kit')).toBe('bbd789bb9248b0dc');
  expect(thingOf('ranker.flisk.si', '/acme/shop-kit')).toEqual({ site: 'ranker.flisk.si', kind: 'product', id: codeOf('ranker.flisk.si', 'acme/shop-kit') });
  expect(thingOf('tools.flisk.si', '/zh/listing/sentry')).toEqual(thingOf('tools.flisk.si', '/listing/sentry'));
  expect(thingOf('cmd.flisk.si', '/iac/')?.id).toBe(codeOf('cmd.flisk.si', 'iac'));
  expect(thingOf('learn.flisk.si', '/courses/node-react')?.id).toBe(codeOf('learn.flisk.si', 'courses/node-react'));
  const text = JSON.stringify(publicThings([{ site: 'ranker.flisk.si', path: '/jane-doe/private-words', v: 9 }]));
  expect(text).not.toMatch(/jane|private/);
});

test('one film under two titles does not count its people twice', () => {
  expect(publicThings([{ site: videos, path: '/watch/vimeo/a/12', v: 6 }, { site: videos, path: '/watch/vimeo/b/12', v: 7 }])).toEqual([{ site: videos, kind: 'watch', id: '12', people: 7 }]);
});

test('a page view is marked only when the browser did not ask to be left alone', async () => {
  const env = fakeEnv();
  const mark = async (body, headers) => { const n = env.points.length; await handleBeacon(beacon({ d: 'flisk.sh', p: '/', r: '', ...body }, headers), env); return env.points[n].doubles[1]; };
  expect(await mark({})).toBe(1);
  expect(await mark({}, { dnt: '1' })).toBe(0);
  expect(await mark({}, { 'sec-gpc': '1' })).toBe(0);
  expect(await mark({ e: 'event', n: 'signup' })).toBe(0);
  expect(await mark({ e: 'event', n: 'play' })).toBe(1);
  expect(await mark({ e: 'event', n: 'play' }, { dnt: '1' })).toBe(0);
});

test('a record has no more fields than Analytics Engine takes', () => {
  expect(MOST_BLOBS).toBe(20);
  expect(BLOBS.length).toBeLessThanOrEqual(MOST_BLOBS);
  expect(() => fakeEnv().EVENTS.writeDataPoint({ indexes: ['a'], blobs: Array(21).fill(''), doubles: [1] })).toThrow('20 blobs');
});

// The queries themselves, run on SQLite: only the names of the date functions differ from Analytics Engine.
function store(visits) {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE flisk_analytics (timestamp TEXT, index1, blob1, blob4, blob5, blob6, blob7, blob8, blob12, blob14, blob15, blob19, double2)');
  for (const v of visits) db.query('INSERT INTO flisk_analytics VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(v.day ?? '2026-12-26', v.site ?? games, v.path ?? '/play/koi-pond', 'Poland', 'Firefox', 'Windows', 'Desktop', v.who, 'Warsaw', v.kind ?? '', v.target ?? '', 'AS1 Net', v.mark ?? 1);
  return async (q) => db.query(q.replaceAll("toStartOfInterval(timestamp, INTERVAL '1' DAY)", 'date(timestamp)').replaceAll("toStartOfInterval(timestamp, INTERVAL '1' HOUR)", "strftime('%Y-%m-%d %H:00:00', timestamp)").replaceAll(/ AND timestamp >= NOW\(\) - INTERVAL '\d+' DAY/g, '').replaceAll('CEIL(COUNT(DISTINCT blob8) /', 'CEIL(COUNT(DISTINCT blob8) * 1.0 /')).all();
}
const people = (n, over = {}) => Array.from({ length: n }, (_, i) => ({ who: `p${i}`, ...over }));

test('counts people and not presses, without marked-off visits, and drops what is under five', async () => {
  const sql = store([
    ...people(6), ...people(6), // six people, twice each
    ...people(4, { path: '/play/quiet' }), ...people(3, { path: '/play/quiet', mark: 0 }).map((v) => ({ ...v, who: `x${v.who}` })),
    ...people(9, { path: '/play/pressed', kind: 'event' }),
    ...people(20, { site: videos, path: '/search/secret+words' }),
  ]);
  expect(await trends({}, { sql, cache: fakeCache() })).toEqual({ days: 7, min: 5, items: [{ site: games, kind: 'play', id: 'koi-pond', people: 6 }], plays: [], totals: [{ site: games, kind: 'play', people: 6 }],
    byHour: [{ site: games, id: '', at: '2026-12-26T00', people: 6 }, { site: games, id: 'koi-pond', at: '2026-12-26T00', people: 6 }],
    byDay: [{ site: games, id: '', at: '2026-12-26', people: 6 }, { site: games, id: 'koi-pond', at: '2026-12-26', people: 6 }] });
});

test('one person who comes back every day is one person', async () => {
  const sql = store(['20', '21', '22', '23', '24', '25', '26'].map((d) => ({ who: `d${d}`, day: `2026-12-${d}` })));
  expect((await trends({}, { sql, cache: fakeCache() })).items).toEqual([]);
});

test('an hour needs five people of its own, and nothing says that a smaller one was there', () => {
  const row = (t, v, path = '/play/a') => ({ site: games, path, t, v });
  expect(publicTimes([row('2026-12-26 14:00:00', 5), row('2026-12-26 15:00:00', 4), row('x', 9), row('2026-12-26 14:00:00', 9, '/play/Jane Doe'), row('2026-12-26 13:00:00', 8, '')], 'HOUR'))
    .toEqual([{ site: games, id: '', at: '2026-12-26T13', people: 8 }, { site: games, id: 'a', at: '2026-12-26T14', people: 5 }]);
  expect(publicTimes([row('2026-12-26 00:00:00', 7)], 'DAY')).toEqual([{ site: games, id: 'a', at: '2026-12-26', people: 7 }]);
});

test('GET /api/trends needs no key and says so when the numbers cannot be read', async () => {
  const res = await handle(new Request('https://analytics.flisk.si/api/trends'), fakeEnv());
  expect([200, 502]).toContain(res.status);
  expect(res.status === 200 ? (await res.json()).min : (await res.json()).code).toBe(res.status === 200 ? 5 : 'trends_unavailable');
});

test('a play is counted by people, from five on, and only as a code', async () => {
  const path = '/watch/youtube/a-title/8DEN90VhnRo';
  const play = (n, over) => people(n, { site: videos, path, kind: 'event', target: 'play', ...over });
  const sql = store([
    ...play(5), ...play(5),
    ...play(4, { path: '/watch/vimeo/x/123' }),
    ...play(9, { path: '/watch/ccc/quiet/talk-1', target: 'hover_open' }),
    ...play(9, { path: '/search/secret+words' }),
  ]);
  expect((await trends({}, { sql, cache: fakeCache() })).plays).toEqual([{ site: videos, id: codeOf(videos, 'youtube/8DEN90VhnRo'), people: 5 }]);
});
