// Which Flisk services may call analytics with a signed token, and for what (flisk-sh/connectors ADR 0127, 0129 and 0134).
// The token is a standard JWT (service-jwt.js) sent as Authorization: Bearer <jwt>. The person is its `sub`; they still have to
// be someone who may sign in (allowed() in auth.js), and every route still checks that the site is theirs.
// The public keys are Worker secrets that flisk-sh/secrets sets (FS1_PUB_<CALLER>_<time>). A caller without one is refused.
import { callersWithKeys, ServiceJwtError, serviceJwtOf, verifyServiceJwt } from './service-jwt.js';

// The gateway calls only for what a person ticked and approved there (ADR 0134). Reads use `approved` too (ADR 0127).
// Flisk Business shows a signed-in owner their own numbers (flisk-sh/connectors ADR 0143): two reads, when the person opens
// the page, and `only` holds which ranges and parts it may ask for. Widening them is a reviewed change here.
export const CALLERS = {
  connectors: { actions: ['list_sites', 'site_stats', 'install_snippet', 'click_heatmap', 'stuck_visitors', 'add_site'], why: ['approved'] },
  // Flisk Platform shows a person the visitors of the app they chose (ADR 0132 and platform ADR 0017), under the same limits as Business.
  platform: { actions: ['list_sites', 'site_stats'], why: ['person'], only: { ranges: ['7d', '30d'], parts: ['pages', 'channels'] } },
  business: { actions: ['list_sites', 'site_stats'], why: ['person'], only: { ranges: ['7d', '30d'], parts: ['pages', 'channels'] } },
};

// Whether a /api/stats query stays inside a caller's `only`. from, to and by would pick another window, so none of them
// passes. A query with no parts asks for the default panels, which include others.
export function withinLimits(query, only, defaultParts) {
  const parts = (query.get('parts') ?? defaultParts.join(',')).split(',').filter(Boolean);
  return !['from', 'to', 'by'].some((k) => query.has(k)) && only.ranges.includes(query.get('range') || '30d') && parts.every((p) => only.parts.includes(p));
}

// What leaves for a caller with `only` (ADR 0143, point 3): counts of visitors and page views, top pages and where people
// came from, ten of each. Built field by field, so a new field in stats.js does not reach the caller by itself.
export const limitedSites = (sites) => sites.map(({ domain, total, previous, change, days }) => ({ domain, total, previous, change, days }));

export function limitedStats({ site, range, current, previous, step, series, panels }) {
  const counts = ({ visitors, pageviews }) => ({ visitors, pageviews });
  return {
    site,
    range,
    current: counts(current),
    previous: counts(previous),
    step,
    series: series.map(({ t, v, pv }) => ({ t, v, pv })),
    panels: Object.fromEntries(Object.entries(panels).map(([name, rows]) => [name, rows.slice(0, 10).map(({ k, v }) => ({ k, v }))])),
  };
}

const ROUTES = [
  ['GET', '/api/sites', 'list_sites'],
  ['GET', '/api/stats', 'site_stats'],
  ['GET', '/api/install', 'install_snippet'],
  ['GET', '/api/heatmap', 'click_heatmap'],
  ['GET', '/api/stuck', 'stuck_visitors'],
  ['POST', '/api/sites', 'add_site'],
];
// The action a route runs, or null: /mcp, /api/logs and the rest have none, so no service token opens them.
export const actionOf = (method, path) => ROUTES.find(([m, p]) => m === method && p === path)?.[2] ?? null;

// flisk-sh/secrets tests a new service key at this path (its ADR 0033).
export const CHECK_PATH = '/fs1/check';

export const callersOf = (env) => callersWithKeys(CALLERS, env);

const refusal = (err) => {
  if (err instanceof ServiceJwtError) return { refused: err.reason };
  throw err;
};

// GET /fs1/check: null when the request carries no JWT.
export async function checkJwt(request, { callers, aud, now }) {
  const testers = Object.fromEntries(Object.entries(callers).map(([iss, { keys }]) => [iss, { keys, actions: ['check'], why: ['cleanup'] }]));
  try {
    const jwt = serviceJwtOf(request);
    return jwt && (await verifyServiceJwt(jwt, { callers: testers, aud, action: 'check', now }));
  } catch (err) {
    return refusal(err);
  }
}

// null when the request carries no service token. Else {login, id, only} or {refused: reason}; id is undefined when the token names none,
// only when the caller has no limits beyond its actions.  serviceJwtOf already refuses a request with an Origin header.
export async function tokenLogin(env, request, { path, origin, now = Math.floor(Date.now() / 1000) }) {
  try {
    const jwt = serviceJwtOf(request);
    if (!jwt) return null;
    const got = await verifyServiceJwt(jwt, { callers: callersOf(env), aud: origin, action: actionOf(request.method, path), now });
    console.log(JSON.stringify({ service: got.iss, login: got.login, action: got.action, why: got.why, jti: got.jti }));
    return { login: got.login, id: got.githubId, only: CALLERS[got.iss].only };
  } catch (err) {
    return refusal(err);
  }
}
