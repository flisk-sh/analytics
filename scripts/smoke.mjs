// What a visitor and an agent see on the live site, checked after every deploy (deploy.yml) and against the app in
// bun test (test/smoke.test.js). A deploy that breaks one of these turns the Deploy run red.
//   bun scripts/smoke.mjs                      check https://analytics.flisk.si
//   bun scripts/smoke.mjs https://example.dev  check another origin

const has = (text, part, what) => (text.includes(part) ? '' : `${what}: missing ${JSON.stringify(part)}`);

export const CHECKS = [
  ['health answers 200', async (get) => ((await get('/health')).status === 200 ? '' : '/health is not 200')],
  ['landing page says whether new people can sign in, and may be indexed', async (get) => {
    const html = await (await get('/')).text();
    // Either answer is right: OPEN_SIGN_IN in wrangler.toml decides, and turning it off must not fail the deploy.
    return (html.includes('Free, with daily limits.') ? '' : has(html, 'Not open to new people right now', '/')) || (html.includes('content="noindex"') ? '/ is noindex' : '');
  }],
  ['Hindi landing page keeps Devanagari out of the letter-spaced style', async (get) =>
    has(await (await get('/hi/')).text(), ':lang(hi) :is(', '/hi/')],
  ['a signed-out dashboard link signs in and comes back', async (get) =>
    has(await (await get('/site/flisk.sh')).text(), 'href="/auth/login?next=%2Fsite%2Fflisk.sh"', '/site/flisk.sh')],
  ['cabinet pages stay noindex', async (get) => has(await (await get('/tokens')).text(), 'content="noindex"', '/tokens')],
  ['/api without a key says how to authenticate', async (get) => {
    const r = await get('/api/sites');
    const body = await r.json().catch(() => ({}));
    return r.status === 401 && body.code === 'sign_in' && body.hint ? '' : `/api/sites without a key: ${r.status} ${JSON.stringify(body)}`;
  }],
  ['/api with a wrong key says the key was refused', async (get) => {
    const r = await get('/api/sites', { authorization: `Bearer fa_${'0'.repeat(32)}` });
    const body = await r.json().catch(() => ({}));
    return r.status === 401 && body.code === 'bad_key' ? '' : `/api/sites with a wrong key: ${r.status} ${JSON.stringify(body)}`;
  }],
  ['robots.txt allows only the landing pages', async (get) =>
    has(await (await get('/robots.txt')).text(), 'Allow: /$\nAllow: /hi/$\nDisallow: /', '/robots.txt')],
  ['security.txt expires more than 30 days ahead', async (get) => {
    const m = /^Expires: (.*)$/m.exec(await (await get('/.well-known/security.txt')).text());
    return m && Date.parse(m[1]) - Date.now() > 30 * 864e5 ? '' : `security.txt Expires: ${m?.[1] ?? 'missing'}`;
  }],
];

// Runs every check; returns the list of problems (empty when all pass).
export async function smoke(get) {
  const problems = [];
  for (const [name, check] of CHECKS) {
    const problem = await check(get).catch((e) => `threw ${e.message}`);
    if (problem) problems.push(`${name}: ${problem}`);
  }
  return problems;
}

if (import.meta.main) {
  const origin = process.argv[2] || 'https://analytics.flisk.si';
  const problems = await smoke((path, headers = {}) => fetch(origin + path, { headers, redirect: 'manual' }));
  for (const [name] of CHECKS) if (!problems.some((p) => p.startsWith(`${name}:`))) console.log(`ok  ${name}`);
  for (const p of problems) console.log(`::error::${p}`);
  process.exit(problems.length ? 1 : 0);
}
