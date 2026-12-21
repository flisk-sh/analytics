// Local preview with fake bindings and synthetic numbers. Run: bun scripts/dev.mjs  (http://localhost:8815/dev-login signs you in as odykyi)
import { handle } from '../src/index.js';
import { makeSession } from '../src/session.js';

const PORT = Number(process.env.PORT) || 8815;
const sites = new Map([['flisk.sh', 'odykyi'], ['chat.flisk.si', 'odykyi'], ['fleet.flisk.si', 'odykyi'], ['inference.flisk.si', 'odykyi'], ['flisk-sh.github', 'odykyi'], ['flisk-sh.github-private', 'odykyi']]);
const points = [];
const tokens = [];
const clickRows = [];
// Counts rows by the given columns, the way GROUP BY does: one object per distinct key with its n.
const countBy = (rows, cols) => [...rows.reduce((m, r) => {
  const key = JSON.stringify(cols.map((c) => r[c]));
  const hit = m.get(key) || Object.assign(Object.fromEntries(cols.map((c) => [c, r[c]])), { n: 0 });
  return m.set(key, Object.assign(hit, { n: hit.n + 1 }));
}, new Map()).values()];
const env = {
  PUBLIC_ORIGIN: `http://localhost:${PORT}`, ALLOWED_LOGINS: 'odykyi', SESSION_SECRET: 'dev', HASH_SECRET: 'dev', CF_ACCOUNT_ID: 'x', CF_API_TOKEN: 'x', DAILY_CAP: '1000',
  EVENTS: { writeDataPoint: (p) => { points.push(p); console.log('point', JSON.stringify(p)); } },
  DB: { prepare(sql) { let a = []; const q = { bind: (...x) => { a = x; return q; },
    // Answers by table, so each page gets rows of its own shape (tokens, sites) and empty results for the rest.
    all: async () => {
      if (/FROM tokens/.test(sql)) return { results: tokens.filter((t) => t.owner === a[0]).sort((x, y) => y.created - x.created).map(({ hash, label, created }) => ({ hash, label, created })) };
      if (/FROM sites/.test(sql)) return { results: [...sites].filter(([, owner]) => !/WHERE owner/.test(sql) || owner === a[0]).map(([domain]) => ({ domain })) };
      // Click map: bind order is site, page, dev, since (src/clicks.js).
      if (/FROM clicks/.test(sql)) {
        const rows = clickRows.filter((c) => c.site === a[0] && c.page === a[1] && c.dev === a[2] && c.day >= a[3]);
        if (/GROUP BY target/.test(sql)) return { results: countBy(rows, ['target', 'kind']).sort((x, y) => y.n - x.n) };
        if (/GROUP BY cx/.test(sql)) return { results: countBy(rows.map((c) => ({ cx: Math.floor(c.x / 5), cy: Math.floor(c.y / 50) })), ['cx', 'cy']) };
        return { results: [{ n: rows.length, dead: rows.filter((c) => c.kind === 'dead').length }] };
      }
      return { results: [] };
    },
    first: async () => {
      if (/FROM tokens/.test(sql)) { const t = tokens.find((x) => x.hash === a[0]); return t ? { owner: t.owner } : null; }
      if (/FROM sites/.test(sql)) return sites.has(a[0]) ? { owner: sites.get(a[0]) } : null;
      return null;
    },
    run: async () => {
      // meta.changes tells addSite whether the row was new (created: true) or already there.
      let changes = 0;
      if (/INSERT INTO sites/.test(sql) && !sites.has(a[0])) { sites.set(a[0], a[1]); changes = 1; }
      if (/INSERT INTO tokens/.test(sql)) tokens.push({ hash: a[0], owner: a[1], label: a[2], created: a[3] });
      if (/DELETE FROM tokens/.test(sql)) tokens.splice(0, tokens.length, ...tokens.filter((t) => !(t.owner === a[0] && t.hash.slice(0, 12) === a[1])));
      if (/INSERT INTO clicks/.test(sql)) clickRows.push({ site: a[0], day: a[1], page: a[2], dev: a[3], x: a[4], y: a[5], kind: a[6], target: a[7] });
      return { meta: { changes } };
    } }; return q; },
    // D1 batch() runs the statements together. Without it recordClicks threw and the beacon dropped the clicks silently.
    batch: (stmts) => Promise.all(stmts.map((s) => s.run())) },
};

// Synthetic Analytics Engine answers, so the pages have something to draw.
const VALS = [38,44,41,52,60,47,39,55,63,71,68,59,64,82,91,77,70,66,88,97,104,93,85,99,112,128,121,109,134,147];
const LISTS = { blob3: [['Direct',817],['Referral',529],['Social',361],['Organic Search',216]], blob2: [['Direct / None',817],['GitHub',529],['X (Twitter)',361],['Google',216],['Hacker News',120]], blob1: [['/',1442],['/docs/quickstart/',649],['/layers/',433],['/agents/',264],['/docs/',192]], blob4: [['Netherlands',745],['India',529],['United States',409],['Germany',192]], blob5: [['Chrome',1394],['Safari',409],['Firefox',240],['Edge',96]], blob6: [['macOS',900],['Windows',700],['Linux',300],['iOS',200]], blob7: [['Desktop',1700],['Mobile',650],['Tablet',60]], blob16: [['nl',745],['hi',529],['en',409],['de',192]], blob15: [['github.com/flisk-sh/flisk-cli',212],['news.ycombinator.com/item',64],['x.com/flisk_sh',41],['flisk.sh/downloads/flisk.zip',18]] };
const PATHS = ['/', '/docs/quickstart/', '/layers/', '/agents/', '/docs/'], SRC = ['Direct / None', 'GitHub', 'X (Twitter)', 'Google', 'Hacker News'], CITY = ['Amsterdam', 'Bengaluru', 'Austin', 'Berlin', ''];
const logRows = (n) => Array.from({ length: n }, (_, i) => ({ t: new Date(Date.now() - i * 97e3 - 5e3).toISOString().slice(0, 19).replace('T', ' '), kind: i % 5 === 3 ? 'click' : '', path: PATHS[i % 5], target: i % 5 === 3 ? ['github.com/flisk-sh/flisk-cli', 'x.com/flisk_sh'][i % 2] : '', source: SRC[i % 5], country: ['Netherlands', 'India', 'United States', 'Germany', ''][i % 5], city: CITY[i % 5], browser: ['Chrome', 'Safari', 'Firefox'][i % 3], os: ['macOS', 'Windows', 'Linux'][i % 3], device: 'Desktop', visitor: 'a1b2c3d4e5f6a7b8' }));
// Fake rows per bucket: busier by day, a spike in the last two days, so zoom and hover have something to show.
const seriesRows = (q) => { const step = /INTERVAL '1' (HOUR|DAY|WEEK)/.exec(q)[1], ms = { HOUR: 3600e3, DAY: 86400e3, WEEK: 604800e3 }[step], count = { HOUR: 24 * 60, DAY: 400, WEEK: 60 }[step], top = Math.floor(Date.now() / ms) * ms; return Array.from({ length: count }, (_, i) => { const t = top - i * ms, h = new Date(t).getUTCHours(), base = step === 'HOUR' ? 3 + 5 * Math.sin(((h - 6) / 24) * 2 * Math.PI) ** 2 : step === 'DAY' ? 60 : 400, boost = i < (step === 'HOUR' ? 48 : 3) ? 2.5 : 1, v = Math.round(base * boost * (0.7 + ((i * 7919) % 13) / 20)); return { t: new Date(t).toISOString().slice(0, 19).replace('T', ' '), v: String(v), pv: String(Math.round(v * 1.9)), vs: String(Math.round(v * 1.2)) }; }); };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes('analytics_engine/sql')) return realFetch(url, init);
  const q = String(init.body), j = (data) => new Response(JSON.stringify({ data }));
  // Answer like Analytics Engine does: it has no WEEK unit, and the dev server used to hide that.
  if (/INTERVAL '\d+' WEEK/.test(q)) return new Response('Input was invalid: unsupported time unit: WEEK', { status: 422 });
  const day = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10) + ' 00:00:00';
  // siteLogs orders by its alias `t`; without this match the query fell through to the stats fallback and the log showed blank rows.
  // The kind filter (blob14) is applied here too, the way the SQL does it, so the Clicks view only lists clicks.
  if (/ORDER BY t DESC/.test(q)) {
    const want = /blob14 = 'click'/.test(q) ? 'click' : /blob14 = ''/.test(q) ? 'pageview' : '';
    return j(logRows(200).filter((r) => !want || (want === 'click' ? r.kind === 'click' : r.kind !== 'click')).slice(0, Number(/LIMIT (\d+)/.exec(q)[1])));
  }
  // The org page (src/org.js): links as pages, the sites they open as sources.
  if (/index1 = 'flisk-sh\.github/.test(q) && q.includes('GROUP BY k')) {
    if (q.includes("blob14 = 'event'")) return j([{ k: 'own-coffee → owned', v: '9' }, { k: 'own-wedding → owned', v: '3' }]);
    if (/blob1 AS k/.test(q)) return j([['/own-coffee', 31], ['/card-code', 18], ['/own-wedding', 12], ['/card-citable', 7]].map(([k, v]) => ({ k, v })));
    if (/blob[23] AS k/.test(q)) return j([['chat.flisk.si', 43], ['code.flisk.si', 18], ['citable.flisk.si', 7]].map(([k, v]) => ({ k, v })));
  }
  if (q.includes("blob14 = 'event'") && q.includes('GROUP BY k')) return j([{ k: 'install_copied', v: '84' }, { k: 'first_chat_message', v: '37' }, { k: 'link_published', v: '12' }, { k: 'key_created', v: '5' }]);
  if (q.includes('GROUP BY k')) { const col = /(blob\d+) AS k/.exec(q)[1]; return j((LISTS[col] || []).map(([k, v]) => ({ k, v: String(v) }))); }
  if (q.includes("index1 IN")) return j([...sites.keys()].flatMap((s, i) => VALS.map((v, n) => ({ site: s, t: day(29 - n), v: String(Math.round(v / (i + 1))) }))));
  if (q.includes('GROUP BY t')) return j(seriesRows(q));
  if (q.includes('FROM (SELECT')) return j([{ sessions: '3510', bounces: '1440', dur: '132' }]);
  if (q.includes("INTERVAL '5' MINUTE")) return j([{ v: '3' }]);
  return j([{ pv: q.includes('<=') ? '9000' : '11780', uv: q.includes('<=') ? '2040' : '2404', visits: '3510' }]);
};

Bun.serve({ port: PORT, async fetch(req) {
  const u = new URL(req.url);
  if (u.pathname === '/dev-login') return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': await makeSession(env, 'odykyi').then((c) => c.replace('; Secure', '')) } });
  return handle(req, env);
} });
console.log(`analytics dev on http://localhost:${PORT}  (sign in: /dev-login)`);
