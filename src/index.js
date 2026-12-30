import { forAccount, isOldTab } from './old-tab.js';
import { allowed, auth, isOpen, onList, siteOf } from './auth.js';
import { addReads, checkReads, limit, LimitError } from './limits.js';
import { isOrg } from './org.js';
import { CORS, handleBeacon, markOwner, resetSitesCache } from './ingest.js';
import { DEFAULT_PANELS, searchVisits, siteLogs, siteStats, sitesOverview, validDomain, stuckVisitors } from './stats.js';
import { snippets, dashboardPage, dataPage, deletedPage, installPage, loginPage, messagePage, ignorePage, ignoredPage, newSitePage, removePage, sitesPage, startPage, teamPage, tokensPage, visitorsPage } from './ui.js';
import { handleCliCount } from './cli-count.js';
import { cliWeeks, cliWeeksPage } from './cli-weeks.js';
import { keepStages, stageMoves } from './stage-days.js';
import { productStages, stagesPage } from './stages.js';
import { trends } from './trends.js';
import { issueList } from './issue-list.js';
import { publicIssues } from './issues.js';
import { KEY, activeVisitors } from './visitors.js';
import { hidePast, ignoreCookie, isIgnored } from './ignore.js';
import { fillSoon, keepId, ownsName, saveSignIn } from './people.js';
import { addSite, cleanDomain, deletePerson, fliskSites, hostOfSite, listDomains, may, moveSites, ownerOf, projectIds, removeSite, setProjectId, sitesOf } from './sites.js';
import { isTeam, teamsOf } from './teams.js';
import { isProjectId, platformClient } from './platform.js';
import { bearerLogin, createToken, isProbeKey, listTokens, revokeToken } from './tokens.js';
import { clickMap } from './clicks.js';
import { heatmap } from './heatmap.js';
import { endowment, endowmentParams } from './endowment.js';
import { reportUsage } from './usage-report.js';
import { mcpResponse } from './mcp.js';
import { callersOf, CHECK_PATH, checkJwt, limitedSites, limitedStats, tokenLogin, withinLimits } from './service-callers.js';
import { addCall, CallCounter, totalCalls } from './counter.js';
import { publicFile } from './public-files.js';
import { notFoundPage } from './not-found.js';
import { withSecurityHeaders } from './security-headers.js';

export { cleanDomain, CallCounter };

const SECURITY = {
  'x-content-type-options': 'nosniff',
  // SAMEORIGIN and frame-ancestors 'self': the click heatmap previews this site's own pages; no other site may frame it.
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'same-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'none'; style-src 'self' 'unsafe-inline' https://flisk.si; font-src 'self' https://raw.githubusercontent.com; script-src 'self' 'unsafe-inline' https://flisk.si https://flisk.sh https://flisk.sh; img-src 'self' data: https:; frame-src https:; form-action 'self'; connect-src 'self' https://flisk.sh https://raw.githubusercontent.com/flisk-sh/gel/red-defaults/; frame-ancestors 'self'; base-uri 'none'",
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
// API errors for agents: \`error\` (the sentence, kept for older clients), a stable \`code\` and a \`hint\` that says what to do next.
const apiError = (status, { code, error, hint }) => json(status, { error, code, hint });
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SECURITY } });
const redirect = (location, cookie) => { const h = new Headers({ location }); if (cookie) for (const c of [].concat(cookie)) h.append('set-cookie', c); return new Response(null, { status: 303, headers: h }); };

const OTHER_ACCOUNT = 'The data under this GitHub name belongs to another GitHub account. Write to hello@flisk.sh.';
// The signed-in person's Flisk projects that have a website, as [{ id, name, host }], or null when the platform did not answer. Only a
// person signed in with GitHub (an id) is asked: an API key has no GitHub id, so a key never reaches the platform.
const fliskOf = (env, session) => platformClient(env, { login: session?.login, id: session?.id });
const withHost = (list) => (list ?? []).map((p) => ({ id: p.id, name: p.name, host: hostOfSite(p.site) })).filter((p) => p.host);

// The landing page says whether new people can sign in, so there is one page and one tag for each answer.
const landings = { true: { landing: loginPage() }, false: { landing: loginPage('', 'en', false, '', false) } };
async function landingPage(request, open) {
  const page = landings[open], { landing } = page;
  const head = request.method === 'HEAD';
  const response = html(head ? null : landing);
  response.headers.append('vary', 'Cookie');
  if (request.headers.has('cookie')) return response;

  page.tag ??= crypto.subtle.digest('SHA-256', new TextEncoder().encode(landing))
    .then((digest) => `W/"${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}"`);
  const etag = await page.tag;
  response.headers.set('etag', etag);
  response.headers.set('cache-control', 'public, max-age=300');
  const matches = request.headers.get('if-none-match')?.split(',').some((value) => {
    const tag = value.trim();
    return tag === '*' || tag.replace(/^W\//, '') === etag.slice(2);
  });
  return matches ? new Response(null, { status: 304, headers: response.headers }) : response;
}

const FRESH = 'fa_fresh';
const PAGES = /^\/(new|ignore|keys|tokens|data|team|sites|cli-weeks|stages|site\/[^/]+(\/(install|remove))?)?$/;
// Where to go after a sign-in: a cabinet page, without its query. Only the domain that /new?domain= fills in comes along, cleaned.
export function pageAfter(want) {
  const [path, query] = String(want || '').split('?');
  if (!PAGES.test(path)) return '/';
  const domain = path === '/new' ? cleanDomain(new URLSearchParams(query).get('domain')) : '';
  return domain ? `/new?domain=${domain}` : path;
}
// Pages that only ever read. `/sites` and `/keys` also take a POST.
const READ_ONLY_PAGES = /^\/(new|cli-weeks|stages|site\/[^/]+(\/install)?)?$/;
const cookieOf = (request, name) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get('cookie') || '')?.[1] || '';

// reads: whose numbers were read, and how many queries it took. Counted when the answer is ready (src/limits.js).
async function forOneAccount(request, env, answer) {
  const session = await auth.read(request, siteOf(env, request)).catch(() => null);
  if (isOldTab(request, session)) {
    if (new URL(request.url).pathname.startsWith('/api/')) return apiError(409, { code: 'other_account_now', error: 'You switched to another account in another tab. Nothing was changed. Reload this page.', hint: 'Reload the page.' });
    return html(messagePage('You switched account', `You switched to another account in another tab. Nothing was changed. You are signed in as ${session.login}.`), 409);
  }
  const res = await answer();
  if (!session || !(res.headers.get('content-type') || '').startsWith('text/html') || res.headers.get('cache-control') !== 'no-store' || !res.body) return res;
  return new Response(forAccount(await res.text(), session.id), res);
}
export async function handle(request, env, opts = {}) {
  const reads = { login: '', n: 0 };
  const res = withSecurityHeaders(await forOneAccount(request, env, () => route(request, { ...env, onRead: (n = 1) => { reads.n += n; } }, { ...opts, reads })));
  await addReads(env, reads.login, reads.n);
  return res;
}

function limited(e, asked) {
  const res = json(429, { code: 'daily_limit', error: e.message, hint: 'Wait until 00:00 UTC, then try again.' });
  res.headers.set('retry-after', String(Math.ceil((864e5 - (asked % 864e5)) / 1000)));
  return res;
}
// Answers that read numbers. /api/sites is not here: past the limit it still lists the sites, without numbers.
const READS = new Set(['/api/stats', '/api/clicks', '/api/heatmap', '/api/endowment', '/api/stuck', '/api/logs', '/api/search', '/api/visitors']);

// The stages of today and what moved before. Without the saved days there is still a stage.
async function withMoves(env, login) {
  const [now, past] = await Promise.all([sitesOf(env, { login }).then((domains) => productStages(env, domains)), stageMoves(env).catch((e) => { console.error('moves failed', String(e?.message ?? e).slice(0, 200)); return { since: null, moves: [] }; })]);
  return { ...now, ...past };
}

async function route(request, env, { waitUntil = null, reads = {} } = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  // Public, on flisk.sh too (its own cookie): the second step of "Don't count me". ?on=0 counts the browser again.
  if (path === '/_f/ignore' && method === 'GET') {
    const on = url.searchParams.get('on') !== '0';
    const res = html(ignoredPage(on));
    res.headers.append('set-cookie', ignoreCookie(request, on));
    return res;
  }

  // A page route only reads. Answer write verbs with 405 instead of rendering
  // the page with a 200, so a script posting to the wrong address cannot look
  // like it worked.
  if (method !== 'GET' && method !== 'HEAD' && READ_ONLY_PAGES.test(path)) {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', ...SECURITY } });
  }

  // The beacon first: it is the hot path and needs no session.
  // /_f/e is the same beacon on a site's own address (see the routes in wrangler.toml).
  if (path === '/e' || path === '/_f/e') {
    if (method === 'POST' || method === 'OPTIONS') return handleBeacon(request, env);
    return new Response(null, { status: 405, headers: CORS });
  }
  // The weekly count of the Flisk CLI, from people who said yes (docs/adr/0017).
  if (path === '/cli') return handleCliCount(request, env, Date.now(), waitUntil);
  if (path === '/health') {
    // The deploy asks /health, so the fill starts with no one signing in.
    fillSoon(env, waitUntil);
    return json(200, { ok: true });
  }
  // flisk-sh/secrets tests a new service key here before it gives the caller its half (its ADR 0033).
  if (method === 'GET' && path === CHECK_PATH) {
    const jwt = await checkJwt(request, { callers: callersOf(env), aud: env.PUBLIC_ORIGIN || url.origin, now: Math.floor(Date.now() / 1000) });
    return new Response(null, { status: jwt && !jwt.refused ? 204 : 401, headers: { 'cache-control': 'no-store', ...SECURITY } });
  }
  // The number of MCP tool calls so far (src/counter.js), public: what GEL's endowment check reads.
  if (path === '/api/count' && method === 'GET') {
    const made = env.COUNTER ? await totalCalls(env.COUNTER) : undefined;
    return made === undefined ? apiError(503, { code: 'count_unavailable', error: 'count unavailable', hint: 'The counter did not answer. Try again in a minute.' }) : json(200, { made });
  }
  // What goes wrong on Flisk's own sites, for GEL: site, page, button and how many people. Nothing about a visitor (docs/adr/0012).
  if (path === '/api/issues' && method === 'GET') {
    try {
      // GEL asks this several times a day, so the first time each day also saves the stages: no cron trigger (docs/adr/0026).
      const own = await fliskSites(env);
      waitUntil?.(keepStages(env, () => productStages(env, own)).catch((e) => console.error('stages not saved', String(e?.message ?? e).slice(0, 200))));
      const { days, lastStored, quietHours, issues } = await issueList(env, own, { forGel: true }, { ttl: 3600 });
      return json(200, { at: new Date().toISOString(), days, lastStored, quietHours, issues: publicIssues(issues) });
    } catch (e) {
      console.error('issues failed', String(e?.message ?? e).slice(0, 300));
      return apiError(502, { code: 'issues_unavailable', error: 'issues unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  // What people opened in Flisk's own catalogues, for trends.flisk.si: a thing and how many people, from 5 on (docs/adr/0013).
  if (path === '/api/trends' && method === 'GET') {
    try {
      return json(200, { at: new Date().toISOString(), ...(await trends(env)) });
    } catch (e) {
      console.error('trends failed', String(e?.message ?? e).slice(0, 300));
      return apiError(502, { code: 'trends_unavailable', error: 'trends unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  // The Hindi landing page is public, like the signed-out English one at /. No redirect by browser language.
  if (path === '/hi' || path === '/hi/') {
    if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', ...SECURITY } });
    // Someone signed in who picks हिन्दी in the header gets a way back to their sites, not a second sign-in button.
    const s = await auth.read(request, siteOf(env, request)).catch(() => null);
    const res = html(loginPage('', 'hi', !!(s && allowed(env, s.login)), '', isOpen(env)));
    res.headers.append('vary', 'Cookie');
    return res;
  }
  // The old address of the keys page. Bookmarks and older copies of the skill still name it.
  if (path === '/tokens' && (method === 'GET' || method === 'HEAD')) return new Response(null, { status: 301, headers: { location: `/keys${url.search}`, ...SECURITY } });
  const file = publicFile(path, method, env.PUBLIC_ORIGIN || url.origin);
  if (file) return file;

  if (path === '/auth/start' || path === '/auth/login') { // /auth/login is the old address
    // The "Get a free API key" button goes to /keys after sign-in, where the key is made. Anything else lands on the sites list.
    // A signed-out visitor to a cabinet page signs in with ?next=<that page> and comes back to it.
    const next = url.searchParams.get('utm_campaign') === 'free-key' ? '/keys' : pageAfter(url.searchParams.get('next'));
    return auth.start(request, siteOf(env, request), { next });
  }
  if (path === '/auth/done') {
    const { user, next } = await auth.done(request, siteOf(env, request));
    const refuse = (status, text) => {
      const res = html(loginPage(text, 'en', false, '', isOpen(env)), status);
      res.headers.append('set-cookie', auth.clearState(siteOf(env, request)));
      return res;
    };
    if (!user) return refuse(400, 'Sign-in expired. Try again.');
    if (!allowed(env, user.login)) return refuse(403, `Flisk Analytics is not open to new people right now, and ${user.login} is not on the list. Ask at hello@flisk.sh.`);
    // Without the secret the cookie cannot be signed.
    if (!env.SESSION_SECRET) return refuse(503, 'This site is not set up for sign-in yet: the session secret is missing. An administrator has to set SESSION_SECRET.');
    if (!(await saveSignIn(env, { ...user, created: Date.parse(user.createdAt) }))) return refuse(403, OTHER_ACCOUNT);
    // Someone with no website yet goes to the first steps on the home page, not to the key page (ADR 0031).
    const to = pageAfter(next);
    const first = to === '/keys' && !onList(env, user.login) && !(await sitesOf(env, user)).length;
    return auth.finish(siteOf(env, request), user, first ? '/' : to);
  }
  if ((path === '/auth/signout' || path === '/logout') && method === 'POST') { // /logout is the old address
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Sign out from the cabinet.'), 403);
    return redirect('/', auth.signOut(siteOf(env, request)));
  }

  // Another Flisk service sends a signed token for one person and one action (src/service-callers.js, ADR 0134 and 0143).
  const service = await tokenLogin(env, request, { path, origin: env.PUBLIC_ORIGIN || url.origin });
  if (service?.refused) return apiError(401, { code: 'service_token_refused', error: 'service token refused', hint: 'The calling service signs each call for one person and one action.' });
  if (service && !allowed(env, service.login)) return apiError(403, { code: 'not_on_the_list', error: 'this login is not on the list', hint: 'Analytics is not open to new people right now. Ask at hello@flisk.sh.' });
  // A token that names a GitHub id is held to the id stored for that name (src/people.js).
  if (service && !(await ownsName(env, service))) return apiError(403, { code: 'other_account', error: 'this GitHub name belongs to another account here', hint: 'Write to hello@flisk.sh.' });
  // Agents send `Authorization: Bearer fa_...` to /mcp and /api/*; people use the GitHub session cookie.
  const isApi = path.startsWith('/api/');
  if (path === '/mcp') {
    const who = await bearerLogin(env, request);
    // GEL's own checks (user agent "gel-...") are not someone using a tool.
    const counts = env.COUNTER && waitUntil && !request.headers.get('user-agent')?.startsWith('gel-');
    if (who) reads.login = who;
    if (who) return mcpResponse(request, env, who, { onCall: counts ? (tool) => waitUntil(addCall(env.COUNTER, tool)) : undefined });
    if (await isProbeKey(env, request)) return mcpResponse(request, env, '', { probeOnly: true });
    return apiError(401, { code: 'bad_key', error: 'send Authorization: Bearer <key>. Make a key at /keys.', hint: 'Make a key at https://analytics.flisk.si/keys and send it as Authorization: Bearer <key>.' });
  }
  const session = await auth.read(request, siteOf(env, request));
  const bearer = service?.login || (isApi && !session ? await bearerLogin(env, request) : '');
  if (!bearer && (!session || !allowed(env, session.login))) {
    // A key that was sent and refused says so; with no key at all, say how to authenticate.
    if (isApi && request.headers.has('authorization')) return apiError(401, { code: 'bad_key', error: 'API key not accepted.', hint: 'Make a new key at https://analytics.flisk.si/keys and send it as Authorization: Bearer <key>.' });
    if (isApi) return apiError(401, { code: 'sign_in', error: 'sign in', hint: 'Send Authorization: Bearer <key> (make one at /keys), or sign in with GitHub in a browser.' });
    if (path === '/') return landingPage(request, isOpen(env));
    // Only real pages show the sign-in; any other address is a plain 404.
    return PAGES.test(path) ? html(loginPage('', 'en', false, pageAfter(path + url.search), isOpen(env))) : html(notFoundPage(), 404);
  }
  // The name in this session may now mean another account's data. API keys are not affected.
  if (!bearer && !(await ownsName(env, session))) {
    const res = isApi ? apiError(403, { code: 'other_account', error: 'this GitHub name belongs to another account here', hint: 'Write to hello@flisk.sh.' }) : html(messagePage('Another account', OTHER_ACCOUNT), 403);
    res.headers.append('set-cookie', auth.signOut(siteOf(env, request)));
    return res;
  }
  const login = bearer || session.login;
  const free = onList(env, login); // Flisk's own people have no personal limits
  // Who this is for the teams (src/teams.js). A key gives only the name; the id stored for it is looked up there.
  const who = { login, id: bearer ? service?.id : session.id };
  reads.login = login;
  if (READS.has(path) && method === 'GET') {
    const asked = Date.now();
    try { await checkReads(env, login); } catch (e) { if (e instanceof LimitError) return limited(e, asked); throw e; }
  }
  // The owner's own visits to their sites are not counted: mark this IP and browser as theirs for the day (see isOwnVisit).
  if (session && !isApi && method === 'GET') {
    await markOwner(env, request, session.login);
    fillSoon(env, waitUntil);
  }

  if (path === '/' && (method === 'GET' || method === 'HEAD')) {
    const first = method === 'GET' && !free && !(await sitesOf(env, who)).length;
    const response = html(method === 'HEAD' ? null : first ? startPage(login, (await listTokens(env, login)).length) : sitesPage(login, free));
    response.headers.append('vary', 'Cookie');
    return response;
  }
  // The form asks the platform once as it opens (2 seconds, kept 60). Any failure is the ordinary field.
  if (path === '/new' && method === 'GET') {
    const list = session && !bearer ? await fliskOf(env, session).list() : null;
    return html(newSitePage(login, '', cleanDomain(url.searchParams.get('domain')), { available: list !== null, projects: withHost(list) }, url.searchParams.get('saved') ? `${cleanDomain(url.searchParams.get('saved'))} is saved to your Flisk projects.` : '', free ? null : limit(env, 'PERSON_SITES')));
  }
  // "Save to my projects": the only way analytics adds anything there, and only from this button.
  if (path === '/flisk-projects' && method === 'POST') {
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Use the button in the cabinet.', login), 403);
    const typed = (await request.formData().catch(() => null))?.get('domain');
    const domain = cleanDomain(typed);
    const flisk = fliskOf(env, session);
    const list = session && !bearer ? await flisk.list() : null;
    const flash = (error) => html(newSitePage(login, error, String(typed ?? '').slice(0, 253), { available: list !== null, projects: withHost(list) }), 400);
    if (!domain) return flash('That is not a domain. Use something like flisk.sh.');
    const saved = session && !bearer ? await flisk.add(domain) : { error: 'Sign in with GitHub in the cabinet to save it.' };
    return saved.error ? flash(saved.error) : redirect(`/new?saved=${encodeURIComponent(domain)}`);
  }
  if (path === '/ignore' && method === 'GET') return html(ignorePage(login, isIgnored(request)));
  if (path === '/ignore' && method === 'POST') {
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Use the button in the cabinet.', login), 403);
    const on = (await request.formData().catch(() => null))?.get('on') !== '0';
    if (on) await hidePast(env, login, request);
    // A meta refresh, not a redirect: form-action 'self' refuses a form that ends on another domain.
    const res = html(ignoredPage(on, `https://flisk.sh/_f/ignore?on=${on ? 1 : 0}`));
    res.headers.append('set-cookie', ignoreCookie(request, on));
    return res;
  }
  if (path === '/sites' && method === 'POST') {
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Add sites from the cabinet.', login), 403);
    const form = await request.formData().catch(() => null);
    const typed = form?.get('domain');
    await keepId(env, session);
    const r = await addSite(env, login, typed);
    if (r.error) return html(newSitePage(login, r.error, String(typed ?? '').slice(0, 253), undefined, '', free ? null : limit(env, 'PERSON_SITES')), r.status);
    const domain = r.domain;
    // A project picked from the person's Flisk projects points to it, if the list the form asked for when it opened has it and its site is
    // this domain. A save never asks the platform and never waits for it: no list, no pointer.
    const picked = String(form?.get('project_id') ?? '');
    const known = session && !bearer && isProjectId(picked) ? fliskOf(env, session).known() : null;
    if (r.created && known?.some((p) => p.id === picked && hostOfSite(p.site) === domain)) await setProjectId(env, { login }, domain, picked);
    return redirect(`/site/${domain}/install`);
  }

  // A new key is shown once on the GET after the POST (post, redirect, get), so reloading the page never makes another key.
  // It travels in a short, HttpOnly cookie for /keys only, cleared on that first GET.
  if (path === '/keys' && method === 'GET') {
    const fresh = /^fa_[0-9a-f]{16,64}$/.test(cookieOf(request, FRESH)) ? { token: cookieOf(request, FRESH) } : null;
    const res = html(tokensPage(login, await listTokens(env, login), fresh));
    if (fresh) res.headers.append('set-cookie', `${FRESH}=; Path=/keys; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
    return res;
  }
  if ((path === '/keys' || path === '/tokens') && method === 'POST') { // a page opened before the move posts to /tokens
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Make keys from the cabinet.', login), 403);
    const form = await request.formData().catch(() => null);
    if (form?.get('revoke')) { await revokeToken(env, login, String(form.get('revoke'))); return redirect('/keys'); }
    await keepId(env, session);
    const made = await createToken(env, login, form?.get('label'));
    if (made.error) return html(tokensPage(login, await listTokens(env, login), null, made.error), 403);
    return redirect('/keys', `${FRESH}=${made.token}; Path=/keys; HttpOnly; Secure; SameSite=Strict; Max-Age=120`);
  }

  // Remove a website: a page that says what stays, with the button on it.
  const gone = /^\/site\/([^/]+)\/remove$/.exec(path);
  if (gone && (method === 'GET' || method === 'POST')) {
    const domain = decodeURIComponent(gone[1]);
    if (!validDomain(domain) || isOrg(domain) || !(await may(env, who, 'change', domain))) return html(messagePage('Site not found', 'It is not in your list.', login), 404);
    if (method === 'GET') return html(removePage(login, domain));
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Use the button in the cabinet.', login), 403);
    await removeSite(env, who, domain);
    resetSitesCache();
    return redirect('/');
  }

  // Websites of a team (src/teams.js): give one of yours to a team you are an admin of, or take one back. Only a press in a browser:
  // it changes who can see the numbers, so no key and no service can do it.
  if (path === '/team' && (method === 'GET' || method === 'POST')) {
    if (bearer || !session) return html(messagePage('Not allowed', 'Sign in with GitHub in the cabinet.', login), 403);
    const page = async (note = '', status = 200) => {
      const all = await teamsOf(env, who, { change: true });
      const teams = (all ?? []).filter((t) => t.role === 'admin');
      return html(teamPage(login, { down: !all, teams: await Promise.all(teams.map(async (t) => ({ ...t, sites: await listDomains(env, t.id) }))), own: await listDomains(env, login) }, note), status);
    };
    if (method === 'GET') return page();
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Use the button in the cabinet.', login), 403);
    const form = await request.formData().catch(() => new FormData());
    const to = String(form.get('to') ?? '');
    const picked = form.getAll('domain').map(String).filter(validDomain);
    if (to && !isTeam(to)) return page('Choose a team.', 400);
    const { moved = 0, error } = await moveSites(env, who, picked, to);
    resetSitesCache();
    if (error) return page(error, 409);
    return page(moved === picked.length && moved ? `Moved ${moved} website${moved === 1 ? '' : 's'}.` : `Moved ${moved} of ${picked.length} websites.`, moved ? 200 : 400);
  }

  // "Your data": what is kept, the limits, and "Delete my data" (flisk-sh/connectors ADR 0136 asks for a sign-in within the hour and
  // the typed name). Only a person in a browser: no key and no service gets here.
  if (path === '/data' && (method === 'GET' || method === 'POST')) {
    const page = async (error = '', status = 200) => html(dataPage(login, { free, fresh: auth.isFresh(session), sites: await listDomains(env, login), keys: (await listTokens(env, login)).length, max: (name) => limit(env, name) }, error), status);
    if (method === 'GET') return page();
    if (!auth.fromOurPages(request, siteOf(env, request))) return html(messagePage('Not allowed', 'Use the button in the cabinet.', login), 403);
    if (free) return page("This account looks after Flisk's own websites, so it cannot be deleted here.", 403);
    if (!auth.isFresh(session)) return page('Sign in again first: your sign-in is more than an hour old.', 403);
    const typed = String((await request.formData().catch(() => null))?.get('name') ?? '').trim();
    if (typed.toLowerCase() !== login.toLowerCase()) return page(`Type ${login} to delete everything.`, 400);
    const left = await deletePerson(env, login);
    resetSitesCache();
    const res = html(deletedPage(left));
    res.headers.append('set-cookie', auth.signOut(siteOf(env, request)));
    return res;
  }

  const m = /^\/site\/([^/]+)(\/install)?$/.exec(path);
  if (m && method === 'GET') {
    const domain = decodeURIComponent(m[1]);
    if (!validDomain(domain) || !(await may(env, who, 'read', domain))) return html(messagePage('Site not found', 'It is not in your list.', login), 404);
    if (m[2] && isOrg(domain)) return redirect(`/site/${domain}`); // nothing to install on GitHub
    return html(m[2] ? installPage(login, domain) : dashboardPage(login, domain, free, await sitesOf(env, who), await may(env, who, 'change', domain)));
  }

  // The person's Flisk projects with a website, for the "Link" line on the sites page. `available` is false whenever the platform could not be asked.
  if (path === '/api/flisk-projects' && method === 'GET') {
    const list = session && !bearer && !service ? await fliskOf(env, session).list() : null;
    return json(200, { available: list !== null, projects: withHost(list) });
  }
  // Link a site to the Flisk project it is, or unlink it: {"id": "<Flisk project id>"} or {"id": null}. A pointer and never a right:
  // who owns the site is still decided here.
  const pointer = /^\/api\/sites\/([^/]+)\/flisk-project$/.exec(path);
  if (pointer && method === 'PUT') {
    if (!session || bearer || service || !auth.fromOurPages(request, siteOf(env, request))) return apiError(403, { code: 'not_from_the_cabinet', error: 'use the button in the cabinet', hint: 'A link is written only from a press on the sites page.' });
    const domain = decodeURIComponent(pointer[1]);
    const id = (await request.json().catch(() => ({})))?.id ?? null;
    if (id !== null && !isProjectId(id)) return apiError(400, { code: 'bad_project', error: 'not a Flisk project', hint: 'Send {"id": "<project id>"} or {"id": null}.' });
    if (id !== null && !(await fliskOf(env, session).list())?.some((p) => p.id === id)) return apiError(409, { code: 'project_not_shown', error: 'Flisk Platform does not show that project now. Try again later.', hint: 'Try again later.' });
    if (!validDomain(domain) || !(await setProjectId(env, who, domain, id))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites.' });
    return json(200, { id });
  }
  if (path === '/api/sites' && method === 'GET') {
    const domains = await sitesOf(env, who);
    // Which Flisk project each site points to, for people. A caller with limits (`only`) gets counts and nothing else.
    const ids = service?.only ? new Map() : await projectIds(env, who);
    // readOnly: a team website of which the person is a member and no admin, so the page offers no change.
    const own = new Set(await listDomains(env, login));
    const adminOf = new Set();
    for (const t of await teamsOf(env, who)) if (t.role === 'admin') for (const d of await listDomains(env, t.id)) adminOf.add(d);
    const pointed = (list) => (service?.only ? list : list.map((s) => ({ ...s, projectId: ids.get(s.domain) ?? null, ...(own.has(s.domain) || adminOf.has(s.domain) ? {} : { readOnly: true }) })));
    try {
      await checkReads(env, login);
      const sites = await sitesOverview(env, domains);
      return json(200, { sites: service?.only ? limitedSites(sites) : pointed(sites) });
    } catch (e) {
      // Past the daily limit the sites are still listed, so a person can open, add and remove them.
      if (e instanceof LimitError) return json(200, { sites: pointed(domains.map((domain) => ({ domain, total: 0, previous: 0, change: null, days: Array(30).fill(0) }))), note: e.message, limit: true });
      return json(200, { sites: pointed(domains.map((domain) => ({ domain, total: 0, previous: 0, change: null, days: Array(30).fill(0) }))), note: 'stats unavailable' });
    }
  }
  // Added for the gateway, which calls HTTP routes: the same as the MCP tools add_site and install_snippet.
  if (path === '/api/sites' && method === 'POST') {
    // With a cookie instead of a key it has to come from our own pages: apps on *.app.flisk.si are the same site for a browser.
    if (!bearer && !auth.fromOurPages(request, siteOf(env, request))) return apiError(403, { code: 'not_from_the_cabinet', error: 'use the form in the cabinet, or an API key', hint: 'Make a key at /keys and send it as Authorization: Bearer <key>.' });
    const body = await request.json().catch(() => null);
    await keepId(env, service ?? session ?? undefined);
    const r = await addSite(env, login, body?.domain);
    return r.error ? json(r.status, { error: r.error, code: r.code ?? 'site_refused', hint: r.hint ?? 'Send {"domain": "example.com"}.' }) : json(200, { domain: r.domain, created: r.created, install: snippets(r.domain) });
  }
  if (path === '/api/install' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (POST /api/sites).' });
    return json(200, snippets(site));
  }
  if (path === '/api/stats' && method === 'GET') {
    if (service?.only && !withinLimits(url.searchParams, service.only, DEFAULT_PANELS)) return apiError(403, { code: 'outside_caller_limits', error: 'this caller may not ask for that', hint: 'Use range=7d or 30d and parts=pages,channels, with no from, to or by.' });
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    const parts = (url.searchParams.get('parts') ?? DEFAULT_PANELS.join(',')).split(',').filter(Boolean);
    try {
      const q = url.searchParams;
      const out = await siteStats(env, site, q.get('range') || '30d', parts, { from: q.get('from') ?? undefined, to: q.get('to') ?? undefined, by: q.get('by') ?? undefined });
      return out ? json(200, service?.only ? limitedStats(out) : out) : apiError(400, { code: 'bad_range', error: 'bad range', hint: 'Use range=today, 7d, 30d or 12m, or from and to in epoch ms (at most 400 days).' });
    } catch (e) {
      console.error('stats failed', site, String(e?.message ?? e).slice(0, 300));
      return apiError(502, { code: 'stats_unavailable', error: 'stats unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  if (path === '/api/clicks' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    try {
      return json(200, await clickMap(env, site, url.searchParams));
    } catch {
      return apiError(502, { code: 'clicks_unavailable', error: 'clicks unavailable', hint: 'The click store did not answer. Try again in a minute.' });
    }
  }
  // The heatmap as data for agents: every click, sums by section and element, scroll depth. Docs: docs/heatmap-api.md.
  if (path === '/api/heatmap' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    try {
      return json(200, await heatmap(env, site, url.searchParams));
    } catch (e) {
      // Before migrations/0001_heatmap.sql has run, the new columns and the scrolls table are missing.
      const msg = String(e?.message ?? e);
      console.error('heatmap failed', site, msg.slice(0, 300));
      return (/no such (column|table)/i.test(msg) ? apiError(502, { code: 'heatmap_not_set_up', error: 'heatmap not set up: migrations/0001_heatmap.sql is not applied yet', hint: 'The database predates the heatmap columns. The next deploy applies the migration by itself; try again after it.' }) : apiError(502, { code: 'heatmap_unavailable', error: 'heatmap unavailable', hint: 'The click store did not answer. Try again in a minute.' }));
    }
  }
  // The endowment effect as counts, for `gel endowment`: how many daily visitors there were and how many of them sent one event (such as `owned`). Counts only.
  if (path === '/api/endowment' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    const p = endowmentParams((k) => url.searchParams.get(k));
    if (!p) return apiError(400, { code: 'bad_event', error: 'bad event name', hint: 'Use the event name as sent by window.flisk: lowercase a-z 0-9 . _ - and at most 40 characters, like owned.' });
    try {
      return json(200, await endowment(env, site, p));
    } catch (e) {
      console.error('endowment failed', site, String(e?.message ?? e).slice(0, 300));
      return apiError(502, { code: 'endowment_unavailable', error: 'endowment unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  // Visitors who may be stuck, for one site or all of the signed-in login's sites (src/journeys.js).
  if (path === '/api/stuck' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (site && (!validDomain(site) || !(await may(env, who, 'read', site)))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    try {
      const sites = site ? [site] : await sitesOf(env, who);
      // The Issues card: the problems of 30 days, without the visitors (src/issue-list.js).
      if (url.searchParams.get('view') === 'issues') return json(200, await issueList(env, sites));
      return json(200, await stuckVisitors(env, sites, { days: url.searchParams.get('days') || 7 }));
    } catch (e) {
      console.error('stuck failed', String(e?.message ?? e).slice(0, 300));
      return apiError(502, { code: 'stuck_unavailable', error: 'stuck visitors unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  if (path === '/api/logs' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (!validDomain(site) || !(await may(env, who, 'read', site))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or add it first (MCP tool add_site).' });
    try {
      return json(200, { site, events: await siteLogs(env, site, { limit: url.searchParams.get('limit') || 50, kind: url.searchParams.get('kind') || '' }) });
    } catch (e) {
      console.error('logs failed', e?.message);
      return apiError(502, { code: 'logs_unavailable', error: 'logs unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  // Who used the sites a lot, and what one of them did. Only for Flisk's own people (docs/adr/0009).
  if (path === '/cli-weeks' && method === 'GET' && free && session) return html(cliWeeksPage(login, await cliWeeks(env).catch((e) => { console.error('cli weeks failed', String(e?.message ?? e).slice(0, 200)); return null; })));
  if (path === '/levels' && method === 'GET' && free && session) return new Response(null, { status: 301, headers: { location: '/stages' } }); // its name until December 28, 2026
  if (path === '/stages' && method === 'GET' && free && session) return html(stagesPage(login, await withMoves(env, login).catch((e) => { console.error('stages failed', String(e?.message ?? e).slice(0, 200)); return null; })));
  if (path === '/api/stages' && method === 'GET') {
    if (!free) return apiError(403, { code: 'not_open', error: 'this view is not open to you', hint: 'It is only for the people who run Flisk.' });
    try {
      return json(200, await withMoves(env, login));
    } catch (e) {
      console.error('stages failed', String(e?.message ?? e).slice(0, 200));
      return apiError(502, { code: 'stages_unavailable', error: 'stages unavailable', hint: 'Analytics Engine or the health file of GEL did not answer. Try again in a minute.' });
    }
  }
  if (path === '/visitors' && method === 'GET' && free && session) return html(visitorsPage(login));
  if (path === '/api/visitors' && method === 'GET') {
    if (!free || !session) return apiError(403, { code: 'not_open', error: 'this view is not open to you', hint: 'It is only for the people who run Flisk, signed in with a browser.' });
    try {
      return json(200, await activeVisitors(env, await sitesOf(env, who), Object.fromEntries(Object.keys(KEY).map((k) => [k, url.searchParams.get(k)]))));
    } catch (e) {
      console.error('visitors failed', e?.message);
      return apiError(502, { code: 'visitors_unavailable', error: 'visitors unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  // The search box: visits by network, place, page or source, in one site or in all sites of the signed-in login.
  if (path === '/api/search' && method === 'GET') {
    const site = url.searchParams.get('site') || '';
    if (site && (!validDomain(site) || !(await may(env, who, 'read', site)))) return apiError(404, { code: 'site_not_found', error: 'site not found', hint: 'Use a domain from GET /api/sites, or leave site out to search all of them.' });
    try {
      return json(200, await searchVisits(env, site ? [site] : await sitesOf(env, who), url.searchParams.get('q')));
    } catch (e) {
      console.error('search failed', e?.message);
      return apiError(502, { code: 'search_unavailable', error: 'search unavailable', hint: 'Analytics Engine did not answer. Try again in a minute.' });
    }
  }
  return html(notFoundPage(), 404);
}

export default {
  fetch: (request, env, ctx) => {
    const waitUntil = ctx?.waitUntil ? (p) => ctx.waitUntil(p) : null;
    // Once a day for each Flisk website, what its visitors did goes to Flisk Traces, one website a request (docs/adr/0035).
    // Only after a beacon: it reads little itself, so the two together stay under what one request may read.
    if (request.method === 'POST' && new URL(request.url).pathname.endsWith('/e')) waitUntil?.(reportUsage(env).catch((e) => console.error('usage not sent', String(e?.message ?? e).replace(/[\r\n]+/g, ' ').slice(0, 200))));
    return handle(request, env, { waitUntil });
  },
};
