// Which Flisk services may call analytics with a signed token, and for what (flisk-sh/connectors ADR 0127, 0129 and 0134).
// The token is a standard JWT (service-jwt.js) sent as Authorization: Bearer <jwt>. The person is its `sub`; they still have to
// be in ALLOWED_LOGINS, and every route still checks that the site is theirs.
// The public keys are Worker secrets that flisk-sh/secrets sets (FS1_PUB_<CALLER>_<time>). A caller without one is refused.
import { callersWithKeys, ServiceJwtError, serviceJwtOf, verifyServiceJwt } from './service-jwt.js';

// Only the gateway calls, and only for what a person ticked and approved there (ADR 0134). Reads use `approved` too (ADR 0127).
export const CALLERS = {
  connectors: { actions: ['list_sites', 'site_stats', 'install_snippet', 'click_heatmap', 'stuck_visitors', 'add_site'], why: ['approved'] },
};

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

// null when the request carries no service token. Else {login, id} or {refused: reason}; id is undefined when the token names none.  serviceJwtOf already refuses a request with an Origin header.
export async function tokenLogin(env, request, { path, origin, now = Math.floor(Date.now() / 1000) }) {
  try {
    const jwt = serviceJwtOf(request);
    if (!jwt) return null;
    const got = await verifyServiceJwt(jwt, { callers: callersOf(env), aud: origin, action: actionOf(request.method, path), now });
    console.log(JSON.stringify({ service: got.iss, login: got.login, action: got.action, why: got.why, jti: got.jti }));
    return { login: got.login, id: got.githubId };
  } catch (err) {
    return refusal(err);
  }
}
