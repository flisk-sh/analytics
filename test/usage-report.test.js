import { beforeEach, expect, test } from 'bun:test';
import { clickLines, forget, reportUsage, visitLine } from '../src/usage-report.js';
import { fakeEnv, sqliteD1 } from './helpers.js';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const stats = async () => ({ current: { visitors: 40, visits: 50, bounceRate: 84 }, previous: { visitors: 30, visits: 45, bounceRate: 90 }, bounceChange: { verdict: 'unclear' } });
function setup() {
  const sent = [];
  const DB = sqliteD1({ 'flisk.sh': 'odykyi', 'games.flisk.si': 'odykyi', 'theirs.example': 'someone' });
  const env = fakeEnv({ DB, TRACES: { report: async (e) => sent.push(e) } });
  const click = (txt, label) => DB.db.query('INSERT INTO clicks (site, page, day, dev, x, y, kind, target, tag, sec, href, cta, txt, vw, ph) VALUES (?, ?, ?, ?, 10, 10, ?, ?, ?, ?, ?, ?, ?, 390, 2000)')
    .run('flisk.sh', '/', '2026-12-30', 'mobile', label ? 'ctl' : 'dead', label, 'p', 'hero', '', '', txt);
  return { env, sent, click };
}
beforeEach(() => forget());

test('one website a call, only Flisk ones, each once a day', async () => {
  const { env, sent } = setup();
  const a = await reportUsage(env, NOW, { stats }), b = await reportUsage(env, NOW, { stats });
  expect([a, b].sort()).toEqual(['flisk.sh', 'games.flisk.si']);
  expect(await reportUsage(env, NOW, { stats })).toBeNull();
  forget();
  expect(await reportUsage(env, NOW, { stats })).toBeNull();
  expect(sent.map((e) => e.route).sort()).toEqual(['/usage/flisk.sh', '/usage/games.flisk.si']);
  expect(await reportUsage(env, NOW + 86400_000, { stats })).not.toBeNull();
});

test('clicks are sent for the phone, without any words of the page', async () => {
  const { env, sent, click } = setup();
  click('secret words of a person', 'Label with words');
  click('other private words', '');
  await reportUsage(env, NOW, { stats });
  const phone = sent.find((e) => e.route === '/usage/flisk.sh/phone');
  expect(phone.kind).toBe('sampled');
  expect(phone.actual).toContain('clicks=2');
  expect(phone.actual).toContain('dead=50%');
  expect(phone.actual).toContain('hero p x1');
  expect(JSON.stringify(sent)).not.toMatch(/words|private|secret/);
  expect(sent.some((e) => e.route === '/usage/flisk.sh/desktop')).toBe(false);
});

test('without Traces nothing is read or written', async () => {
  const { env } = setup();
  env.TRACES = undefined;
  expect(await reportUsage(env, NOW, { stats })).toBeNull();
  expect(env.DB.db.query('SELECT COUNT(*) AS n FROM usage_sent').get().n).toBe(0);
});

test('a line fits in what Traces keeps of a field, and a long path or a name in it is cut', () => {
  const e = { dead: false, section: 'x'.repeat(60), tag: 'a', href: '/@someone/notes/abc/def', clicks: 9 };
  const d = { dead: true, section: 'y'.repeat(60), tag: 'div', clicks: 2 };
  const lines = clickLines({ elements: [e, e, e, d], totals: { clicks: 29, dead_share: 0.07 }, scroll: { median_depth: null } });
  expect(lines.clicked.length).toBeLessThanOrEqual(200);
  expect(lines.clicked).not.toContain('someone');
  expect(lines.dead).toContain(' div x2');
  expect(visitLine({ current: { visitors: 0, visits: 0, bounceRate: null }, previous: { visitors: 0, visits: 0, bounceRate: null }, bounceChange: null })).toContain('bounce=-%');
});

test('a website whose send fails is tried again, and its line has the period before', async () => {
  const { env, sent } = setup();
  const report = env.TRACES.report;
  env.TRACES.report = async () => { throw new Error('Traces is away'); };
  await expect(reportUsage(env, NOW, { stats })).rejects.toThrow('away');
  env.TRACES.report = report;
  await reportUsage(env, NOW, { stats });
  await reportUsage(env, NOW, { stats });
  expect(sent.filter((e) => e.why === 'visitor summary')).toHaveLength(2);
  expect(sent[0].actual).toContain('visits-before=45');
});

test('a website that cannot be sent does not hold the others back', async () => {
  const { env, sent } = setup();
  const broken = async (e, site) => { if (site === 'flisk.sh') throw new Error('too much to read'); return stats(); };
  await expect(reportUsage(env, NOW, { stats: broken })).rejects.toThrow('too much');
  expect(await reportUsage(env, NOW, { stats: broken })).toBe('games.flisk.si');
  expect(sent.map((e) => e.route)).toEqual(['/usage/games.flisk.si']);
});
